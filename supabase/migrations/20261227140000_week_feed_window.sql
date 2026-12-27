-- Snapsong 7-day feed window: friends can see and interact with posts from
-- the last 7 days (today + past 6 days) without an Access Card.
-- Anything older than 7 days requires an Access Card.

drop policy if exists "see own and friends posts" on public.posts;
create policy "see own and friends posts" on public.posts
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      public.is_friend(auth.uid(), user_id)
      and (
        post_date >= public.israel_today() - 6
        or public.has_access_card(user_id, auth.uid())
      )
    )
  );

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
            and (p.post_date >= public.israel_today() - 6 or public.has_access_card(p.user_id, auth.uid()))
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
            and (p.post_date >= public.israel_today() - 6 or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

drop policy if exists "see comments on visible posts" on public.comments;
create policy "see comments on visible posts" on public.comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and (
          p.user_id = auth.uid()
          or (
            public.is_friend(auth.uid(), p.user_id)
            and (p.post_date >= public.israel_today() - 6 or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

drop policy if exists "comment on visible posts" on public.comments;
create policy "comment on visible posts" on public.comments
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and (
          p.user_id = auth.uid()
          or (
            public.is_friend(auth.uid(), p.user_id)
            and (p.post_date >= public.israel_today() - 6 or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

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
            and (p.post_date >= public.israel_today() - 6 or public.has_access_card(p.user_id, auth.uid()))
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
            and (p.post_date >= public.israel_today() - 6 or public.has_access_card(p.user_id, auth.uid()))
          )
        )
    )
  );

notify pgrst, 'reload schema';
