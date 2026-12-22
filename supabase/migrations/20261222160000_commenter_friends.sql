-- Allow viewing profiles of people who commented on visible posts,
-- adding friends directly by user ID from a comment, and public avatar storage.

-- Let users see basic profiles of anyone who commented on a post they can see.
drop policy if exists "see commenters on visible posts" on public.profiles;
create policy "see commenters on visible posts" on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.comments c
      join public.posts p on p.id = c.post_id
      where c.user_id = profiles.id
        and (p.user_id = auth.uid() or public.is_friend(auth.uid(), p.user_id))
    )
  );

-- Add a friend directly by their profile ID (mutual immediately).
create or replace function public.add_friend_by_id(target_id uuid)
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
  if target_id = me then
    raise exception 'That is your own profile';
  end if;

  select * into them from public.profiles where id = target_id;
  if them.id is null then
    raise exception 'User not found';
  end if;

  insert into public.friendships (user_id, friend_id)
  values (me, them.id), (them.id, me)
  on conflict do nothing;

  return them;
end;
$$;

grant execute on function public.add_friend_by_id(uuid) to authenticated;
revoke execute on function public.add_friend_by_id(uuid) from anon, public;

-- Public bucket for profile pictures so avatars load cleanly for friends and commenters.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "upload own avatars" on storage.objects;
create policy "upload own avatars" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "update own avatars" on storage.objects;
create policy "update own avatars" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "delete own avatars" on storage.objects;
create policy "delete own avatars" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
