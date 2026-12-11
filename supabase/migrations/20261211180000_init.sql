-- Snapsong schema: profiles, mutual friendships, one post per user per Israeli day,
-- push tokens, and storage buckets for photos (private) and app releases (public).

-- ---------------------------------------------------------------- helpers

-- The posting day always rolls over at midnight Israel time, wherever the poster is.
create or replace function public.israel_today()
returns date
language sql
stable
as $$
  select (now() at time zone 'Asia/Jerusalem')::date;
$$;

-- 8 characters, no 0/O/1/I so codes read cleanly off a screen.
create or replace function public.gen_friend_code()
returns text
language plpgsql
volatile
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where friend_code = code);
  end loop;
  return code;
end;
$$;

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Friend',
  avatar_url text,
  friend_code text not null unique,
  created_at timestamptz not null default now()
);

-- Stored in both directions: (a, b) and (b, a). Adding a friend is mutual.
create table public.friendships (
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_date date not null default public.israel_today(),
  photo_path text not null,
  track_id bigint not null,
  track_name text not null,
  artist_name text not null,
  artwork_url text,
  preview_url text not null,
  track_view_url text,
  created_at timestamptz not null default now(),
  unique (user_id, post_date)
);
create index posts_date_idx on public.posts (post_date);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- triggers

-- Create a profile for every new account, named from the Google account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url, friend_code)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(new.email, '@', 1),
      'Friend'
    ),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    public.gen_friend_code()
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The server, not the phone, decides which day a post belongs to.
create or replace function public.stamp_post_date()
returns trigger
language plpgsql
as $$
begin
  new.post_date := public.israel_today();
  new.created_at := now();
  return new;
end;
$$;

create trigger posts_stamp_date
  before insert on public.posts
  for each row execute function public.stamp_post_date();

-- ---------------------------------------------------------------- friend helpers

create or replace function public.is_friend(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.friendships where user_id = a and friend_id = b);
$$;

-- Add a friend by their code. Mutual immediately; returns the friend's profile.
create or replace function public.add_friend(code text)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  them public.profiles;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  select * into them from public.profiles where friend_code = upper(trim(code));
  if them.id is null then
    raise exception 'No one has that friend code';
  end if;
  if them.id = me then
    raise exception 'That is your own code';
  end if;

  insert into public.friendships (user_id, friend_id) values (me, them.id), (them.id, me)
  on conflict do nothing;

  return them;
end;
$$;

create or replace function public.remove_friend(friend uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.friendships
  where (user_id = auth.uid() and friend_id = friend)
     or (user_id = friend and friend_id = auth.uid());
$$;

-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.posts enable row level security;
alter table public.push_tokens enable row level security;

create policy "see self and friends" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_friend(auth.uid(), id));

create policy "edit own profile" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "see own friendships" on public.friendships
  for select to authenticated
  using (user_id = auth.uid());

create policy "see own and friends posts" on public.posts
  for select to authenticated
  using (user_id = auth.uid() or public.is_friend(auth.uid(), user_id));

create policy "create own post" on public.posts
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "delete own post" on public.posts
  for delete to authenticated
  using (user_id = auth.uid());

create policy "manage own push tokens" on public.push_tokens
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Explicit grants, so this works whether or not new tables are auto-exposed.
revoke all on public.profiles, public.friendships, public.posts, public.push_tokens from anon;
grant select, update (display_name, avatar_url) on public.profiles to authenticated;
grant select on public.friendships to authenticated;
grant select, insert, delete on public.posts to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
grant execute on function public.israel_today() to authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
revoke execute on function public.add_friend(text) from anon, public;
revoke execute on function public.remove_friend(uuid) from anon, public;

-- ---------------------------------------------------------------- storage

insert into storage.buckets (id, name, public)
values ('photos', 'photos', false), ('releases', 'releases', true)
on conflict (id) do nothing;

-- Photos live at <user id>/<file>. Owners upload and delete; friends can read.
create policy "upload own photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "read own and friends photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_friend(
        auth.uid(),
        case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             then ((storage.foldername(name))[1])::uuid end
      )
    )
  );

create policy "delete own photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
