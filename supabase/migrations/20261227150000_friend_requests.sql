-- Snapsong friend requests: users must accept incoming friend requests before
-- becoming mutual friends and seeing each other's posts/profiles/DMs.

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (sender_id, receiver_id),
  check (sender_id <> receiver_id)
);

create index if not exists friend_requests_receiver_idx on public.friend_requests (receiver_id, created_at desc);
create index if not exists friend_requests_sender_idx on public.friend_requests (sender_id, created_at desc);

alter table public.friend_requests enable row level security;

revoke all on public.friend_requests from anon;
grant select, delete on public.friend_requests to authenticated;

drop policy if exists "see own friend requests" on public.friend_requests;
create policy "see own friend requests" on public.friend_requests
  for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

drop policy if exists "delete own friend requests" on public.friend_requests;
create policy "delete own friend requests" on public.friend_requests
  for delete to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

-- Allow viewing basic profile info (name, avatar, friend_code) of anyone who sent you a request or received yours.
drop policy if exists "see friend request profiles" on public.profiles;
create policy "see friend request profiles" on public.profiles
  for select to authenticated
  using (
    exists (
      select 1 from public.friend_requests r
      where (r.sender_id = auth.uid() and r.receiver_id = profiles.id)
         or (r.receiver_id = auth.uid() and r.sender_id = profiles.id)
    )
  );

-- Internal helper: send request (or auto-accept if the other person already requested you).
create or replace function public._request_friend(target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  them public.profiles;
  reverse_id uuid;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  if target_id = me then
    raise exception 'That is your own code';
  end if;

  select * into them from public.profiles where id = target_id;
  if them.id is null then
    raise exception 'No account matches that code';
  end if;

  if exists (select 1 from public.friendships where user_id = me and friend_id = them.id) then
    return jsonb_build_object('status', 'already_friends', 'profile', to_jsonb(them));
  end if;

  select id into reverse_id
  from public.friend_requests
  where sender_id = them.id and receiver_id = me
  limit 1;

  if reverse_id is not null then
    insert into public.friendships (user_id, friend_id)
    values (me, them.id), (them.id, me)
    on conflict do nothing;

    delete from public.friend_requests
    where (sender_id = them.id and receiver_id = me)
       or (sender_id = me and receiver_id = them.id);

    return jsonb_build_object('status', 'accepted', 'profile', to_jsonb(them));
  end if;

  insert into public.friend_requests (sender_id, receiver_id)
  values (me, them.id)
  on conflict (sender_id, receiver_id) do nothing;

  return jsonb_build_object('status', 'requested', 'profile', to_jsonb(them));
end;
$$;

revoke all on function public._request_friend(uuid) from anon, public, authenticated;

create or replace function public.send_friend_request(code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  them_id uuid;
begin
  select id into them_id
  from public.profiles
  where upper(friend_code) = upper(trim(code));

  if them_id is null then
    raise exception 'No account matches that code';
  end if;

  return public._request_friend(them_id);
end;
$$;

create or replace function public.send_friend_request_by_id(target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public._request_friend(target_id);
end;
$$;

create or replace function public.accept_friend_request(request_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  req public.friend_requests;
  them public.profiles;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  select * into req
  from public.friend_requests
  where id = request_id and receiver_id = me;

  if req.id is null then
    raise exception 'Friend request not found';
  end if;

  insert into public.friendships (user_id, friend_id)
  values (me, req.sender_id), (req.sender_id, me)
  on conflict do nothing;

  delete from public.friend_requests
  where (sender_id = req.sender_id and receiver_id = me)
     or (sender_id = me and receiver_id = req.sender_id);

  select * into them from public.profiles where id = req.sender_id;
  return them;
end;
$$;

create or replace function public.decline_friend_request(request_id uuid)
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

  delete from public.friend_requests
  where id = request_id
    and (receiver_id = me or sender_id = me);
end;
$$;

-- Keep legacy RPCs safe so older app versions send a request instead of bypassing approval.
create or replace function public.add_friend(code text)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  res jsonb;
  them public.profiles;
begin
  res := public.send_friend_request(code);
  select * into them from public.profiles where id = (res->'profile'->>'id')::uuid;
  return them;
end;
$$;

create or replace function public.add_friend_by_id(target_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  res jsonb;
  them public.profiles;
begin
  res := public.send_friend_request_by_id(target_id);
  select * into them from public.profiles where id = (res->'profile'->>'id')::uuid;
  return them;
end;
$$;

grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.send_friend_request_by_id(uuid) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.decline_friend_request(uuid) to authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.add_friend_by_id(uuid) to authenticated;

revoke execute on function public.send_friend_request(text) from anon, public;
revoke execute on function public.send_friend_request_by_id(uuid) from anon, public;
revoke execute on function public.accept_friend_request(uuid) from anon, public;
revoke execute on function public.decline_friend_request(uuid) from anon, public;
revoke execute on function public.add_friend(text) from anon, public;
revoke execute on function public.add_friend_by_id(uuid) from anon, public;

notify pgrst, 'reload schema';
