-- Snapsong Access Cards: give specific friends access to your full post history.
-- Friends can always see today's post; seeing past days requires an Access Card.

create table if not exists public.access_cards (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);

create index if not exists access_cards_viewer_idx on public.access_cards (viewer_id);

create or replace function public.has_access_card(owner uuid, viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.access_cards
    where owner_id = owner and viewer_id = viewer
  );
$$;

alter table public.access_cards enable row level security;

drop policy if exists "see own access cards" on public.access_cards;
create policy "see own access cards" on public.access_cards
  for select to authenticated
  using (owner_id = auth.uid() or viewer_id = auth.uid());

drop policy if exists "give access card to friend" on public.access_cards;
create policy "give access card to friend" on public.access_cards
  for insert to authenticated
  with check (owner_id = auth.uid() and public.is_friend(auth.uid(), viewer_id));

drop policy if exists "revoke access card" on public.access_cards;
create policy "revoke access card" on public.access_cards
  for delete to authenticated
  using (owner_id = auth.uid() or viewer_id = auth.uid());

revoke all on public.access_cards from anon;
grant select, insert, delete on public.access_cards to authenticated;
grant execute on function public.has_access_card(uuid, uuid) to authenticated;

-- Tighten post visibility: friends always see today's post; past history requires an Access Card.
drop policy if exists "see own and friends posts" on public.posts;
create policy "see own and friends posts" on public.posts
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      public.is_friend(auth.uid(), user_id)
      and (
        post_date = public.israel_today()
        or public.has_access_card(user_id, auth.uid())
      )
    )
  );

-- Also clear Access Cards when removing a friend.
create or replace function public.remove_friend(friend uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.access_cards
  where (owner_id = auth.uid() and viewer_id = friend)
     or (owner_id = friend and viewer_id = auth.uid());

  delete from public.friendships
  where (user_id = auth.uid() and friend_id = friend)
     or (user_id = friend and friend_id = auth.uid());
$$;

notify pgrst, 'reload schema';
