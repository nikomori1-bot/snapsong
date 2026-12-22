-- Snapsong comments: friends (and the post owner) can comment on posts they can see.

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index comments_post_created_idx on public.comments (post_id, created_at);

alter table public.comments enable row level security;

create policy "see comments on visible posts" on public.comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and (p.user_id = auth.uid() or public.is_friend(auth.uid(), p.user_id))
    )
  );

create policy "comment on visible posts" on public.comments
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and (p.user_id = auth.uid() or public.is_friend(auth.uid(), p.user_id))
    )
  );

create policy "delete own comments or on own post" on public.comments
  for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and p.user_id = auth.uid()
    )
  );

revoke all on public.comments from anon;
grant select, insert, delete on public.comments to authenticated;
