-- Privacy and safety fixes. Safe to run more than once, and safe on the live project
-- where streak_freezes may already exist.

-- ---------------------------------------------------------------- streak_freezes
-- get_profile_stats reads this table, but no earlier migration created it.
create table if not exists public.streak_freezes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  freeze_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, freeze_date)
);
alter table public.streak_freezes enable row level security;
revoke all on public.streak_freezes from anon, authenticated;

-- ---------------------------------------------------------------- friend graph lookups
-- Only answer questions the caller is part of, and never for signed-out callers.
create or replace function public.is_friend(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() in (a, b)
    and exists (select 1 from public.friendships where user_id = a and friend_id = b);
$$;

create or replace function public.has_access_card(owner uuid, viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() in (owner, viewer)
    and exists (select 1 from public.access_cards where owner_id = owner and viewer_id = viewer);
$$;

revoke execute on function public.is_friend(uuid, uuid) from anon, public;
revoke execute on function public.has_access_card(uuid, uuid) from anon, public;
grant execute on function public.is_friend(uuid, uuid) to authenticated;
grant execute on function public.has_access_card(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- photo files
-- A friend may read a photo file only while they may see the post it belongs to.
-- The post must belong to the folder's owner, so nobody can unlock a file by
-- pointing their own post at it.
create index if not exists posts_photo_path_idx on public.posts (photo_path);

create or replace function public.can_see_photo(path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts p
    where p.photo_path = path
      and p.user_id::text = split_part(path, '/', 1)
      and public.is_friend(auth.uid(), p.user_id)
      and (
        p.post_date >= public.israel_today() - 6
        or public.has_access_card(p.user_id, auth.uid())
      )
  );
$$;
revoke execute on function public.can_see_photo(text) from anon, public;
grant execute on function public.can_see_photo(text) to authenticated;

drop policy if exists "read own and friends photos" on storage.objects;
create policy "read own and friends photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_see_photo(name)
    )
  );

-- ---------------------------------------------------------------- input limits
-- "not valid" applies each rule to new writes without failing on rows that already exist.
alter table public.posts drop constraint if exists posts_text_limits;
alter table public.posts add constraint posts_text_limits check (
  char_length(track_name) <= 500
  and char_length(artist_name) <= 500
  and char_length(coalesce(caption, '')) <= 280
) not valid;

alter table public.posts drop constraint if exists posts_photo_in_own_folder;
alter table public.posts add constraint posts_photo_in_own_folder check (
  split_part(photo_path, '/', 1) = user_id::text and char_length(photo_path) <= 200
) not valid;

-- Only Apple hosts, so a modified client can't make friends' phones call its own server.
alter table public.posts drop constraint if exists posts_apple_urls;
alter table public.posts add constraint posts_apple_urls check (
  preview_url ~ '^https://([a-z0-9-]+\.)+(apple|mzstatic)\.com/' and char_length(preview_url) <= 2000
  and (artwork_url is null or (artwork_url ~ '^https://([a-z0-9-]+\.)+(apple|mzstatic)\.com/' and char_length(artwork_url) <= 2000))
  and (track_view_url is null or (track_view_url ~ '^https://([a-z0-9-]+\.)+apple\.com/' and char_length(track_view_url) <= 2000))
) not valid;

create or replace function public.is_allowed_avatar(url text)
returns boolean
language sql
immutable
as $$
  select url is null or (
    char_length(url) <= 2000
    and (
      url ~ '^https://([a-z0-9-]+\.)*googleusercontent\.com/'
      or url like 'https://fheszyaprxayejwocajl.supabase.co/storage/v1/object/public/avatars/%'
    )
  );
$$;

update public.profiles set display_name = left(display_name, 64) where char_length(display_name) > 64;
alter table public.profiles drop constraint if exists profiles_limits;
alter table public.profiles add constraint profiles_limits check (
  char_length(display_name) between 1 and 64 and public.is_allowed_avatar(avatar_url)
) not valid;

-- Sign-up must never fail because of a long name or an unexpected avatar host.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_avatar text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
begin
  insert into public.profiles (id, display_name, avatar_url, friend_code)
  values (
    new.id,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(new.email, '@', 1), ''),
      'Friend'
    ), 64),
    case when public.is_allowed_avatar(v_avatar) then v_avatar end,
    public.gen_friend_code()
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------- push tokens
-- A phone has one token. Whoever is signed in on it now owns it.
create or replace function public.register_push_token(
  device_token text,
  friend_posts boolean default true,
  dms boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.push_tokens (token, user_id, updated_at, notify_friend_posts, notify_dms)
  values (device_token, auth.uid(), now(), friend_posts, dms)
  on conflict (token) do update
    set user_id = excluded.user_id,
        updated_at = excluded.updated_at,
        notify_friend_posts = excluded.notify_friend_posts,
        notify_dms = excluded.notify_dms;
end;
$$;
revoke execute on function public.register_push_token(text, boolean, boolean) from anon, public;
grant execute on function public.register_push_token(text, boolean, boolean) to authenticated;

-- Set once by the notify functions, so one post or message can't be pushed repeatedly.
alter table public.posts add column if not exists notified_at timestamptz;
alter table public.messages add column if not exists notified_at timestamptz;

-- ---------------------------------------------------------------- deleting is always allowed
-- Taking a photo down is free. Editing, or posting again on a day you already deleted,
-- uses the weekly change.
create table if not exists public.post_deletions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_date date not null,
  primary key (user_id, post_date)
);
alter table public.post_deletions enable row level security;
revoke all on public.post_deletions from anon, authenticated;

create or replace function public.delete_my_post(target_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := public.israel_today();
  v_post public.posts;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.posts
  where id = target_post_id and user_id = v_user
  returning * into v_post;

  if v_post.id is null then
    raise exception 'Post not found';
  end if;

  insert into public.post_deletions (user_id, post_date)
  values (v_user, v_post.post_date)
  on conflict do nothing;

  return jsonb_build_object(
    'deleted', true,
    'photo_path', v_post.photo_path,
    'post_date', v_post.post_date,
    'was_today', v_post.post_date = v_today,
    'can_repost', v_post.post_date = v_today and not exists (
      select 1 from public.weekly_post_changes
      where user_id = v_user and week_start = public.israel_week_start(v_today)
    )
  );
end;
$$;

create or replace function public.charge_repost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.post_deletions
    where user_id = new.user_id and post_date = new.post_date
  ) then
    begin
      insert into public.weekly_post_changes (user_id, week_start, action, post_date)
      values (new.user_id, public.israel_week_start(new.post_date), 'delete', new.post_date);
    exception when unique_violation then
      raise exception 'You already used your weekly post change, so you can post again tomorrow.';
    end;
  end if;
  return new;
end;
$$;
revoke execute on function public.charge_repost() from anon, public, authenticated;

-- Triggers run in name order: this one must come after posts_stamp_date sets post_date.
drop trigger if exists posts_zz_charge_repost on public.posts;
create trigger posts_zz_charge_repost
  before insert on public.posts
  for each row execute function public.charge_repost();

-- ---------------------------------------------------------------- block and report
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

-- Read these in Supabase -> Table Editor -> reports.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_id uuid references public.profiles (id) on delete set null,
  comment_id uuid,
  details text,
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

-- True if either person blocked the other.
create or replace function public.is_blocked_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = auth.uid() and blocked_id = other)
       or (blocker_id = other and blocked_id = auth.uid())
  );
$$;

create or replace function public.block_user(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.friend_requests
  where (sender_id = me and receiver_id = target) or (sender_id = target and receiver_id = me);
  perform public.remove_friend(target);
end;
$$;

create or replace function public.unblock_user(target uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = target;
$$;

create or replace function public.my_blocked_users()
returns table (id uuid, display_name text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.display_name
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

-- Keeps a copy of a reported comment, so deleting it doesn't erase the evidence.
create or replace function public.report_user(target uuid, target_comment uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  if (select count(*) from public.reports
      where reporter_id = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many reports today. Please try again tomorrow.';
  end if;
  insert into public.reports (reporter_id, reported_id, comment_id, details)
  values (
    me, target, target_comment,
    (select c.body from public.comments c where c.id = target_comment and c.user_id = target)
  );
end;
$$;

revoke execute on function public.is_blocked_with(uuid) from anon, public;
revoke execute on function public.block_user(uuid) from anon, public;
revoke execute on function public.unblock_user(uuid) from anon, public;
revoke execute on function public.my_blocked_users() from anon, public;
revoke execute on function public.report_user(uuid, uuid) from anon, public;
grant execute on function public.is_blocked_with(uuid) to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.my_blocked_users() to authenticated;
grant execute on function public.report_user(uuid, uuid) to authenticated;

-- Restrictive policies narrow the existing ones instead of replacing them.
drop policy if exists "hide comments across a block" on public.comments;
create policy "hide comments across a block" on public.comments
  as restrictive for select to authenticated
  using (not public.is_blocked_with(user_id));

drop policy if exists "hide messages across a block" on public.messages;
create policy "hide messages across a block" on public.messages
  as restrictive for select to authenticated
  using (not public.is_blocked_with(sender_id) and not public.is_blocked_with(recipient_id));

-- No friend requests across a block. Same wording as an unknown code, so a blocked
-- person can't tell they were blocked. Applies to every path that creates a request.
create or replace function public.refuse_blocked_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.blocks where blocker_id = new.sender_id and blocked_id = new.receiver_id) then
    raise exception 'You blocked this person. Unblock them in Settings first.';
  end if;
  if exists (select 1 from public.blocks where blocker_id = new.receiver_id and blocked_id = new.sender_id) then
    raise exception 'No account matches that code';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_blocked_request() from anon, public, authenticated;

drop trigger if exists friend_requests_refuse_blocked on public.friend_requests;
create trigger friend_requests_refuse_blocked
  before insert on public.friend_requests
  for each row execute function public.refuse_blocked_request();

notify pgrst, 'reload schema';
