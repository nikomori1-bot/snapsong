-- Snapsong likes: like posts and comments you can see.

create table if not exists public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_likes_post_idx on public.post_likes (post_id);

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists comment_likes_comment_idx on public.comment_likes (comment_id);

alter table public.post_likes enable row level security;
alter table public.comment_likes enable row level security;

drop policy if exists "see post likes" on public.post_likes;
create policy "see post likes" on public.post_likes
  for select to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_likes.post_id
        and (
          p.user_id = auth.uid()
          or (
            public.is_friend(auth.uid(), p.user_id)
            and (p.post_date = public.israel_today() or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

drop policy if exists "like visible posts" on public.post_likes;
create policy "like visible posts" on public.post_likes
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.posts p
      where p.id = post_likes.post_id
        and (
          p.user_id = auth.uid()
          or (
            public.is_friend(auth.uid(), p.user_id)
            and (p.post_date = public.israel_today() or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

drop policy if exists "unlike own post like" on public.post_likes;
create policy "unlike own post like" on public.post_likes
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "see comment likes" on public.comment_likes;
create policy "see comment likes" on public.comment_likes
  for select to authenticated
  using (
    exists (
      select 1
      from public.comments c
      join public.posts p on p.id = c.post_id
      where c.id = comment_likes.comment_id
        and (
          p.user_id = auth.uid()
          or (
            public.is_friend(auth.uid(), p.user_id)
            and (p.post_date = public.israel_today() or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

drop policy if exists "like visible comments" on public.comment_likes;
create policy "like visible comments" on public.comment_likes
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.comments c
      join public.posts p on p.id = c.post_id
      where c.id = comment_likes.comment_id
        and (
          p.user_id = auth.uid()
          or (
            public.is_friend(auth.uid(), p.user_id)
            and (p.post_date = public.israel_today() or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

drop policy if exists "unlike own comment like" on public.comment_likes;
create policy "unlike own comment like" on public.comment_likes
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.post_likes, public.comment_likes from anon;
grant select, insert, delete on public.post_likes, public.comment_likes to authenticated;

notify pgrst, 'reload schema';
