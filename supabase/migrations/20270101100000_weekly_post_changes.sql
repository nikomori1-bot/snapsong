-- Weekly post change/delete allowance: 1 edit OR delete per user per Israel week (Sunday–Saturday).

create or replace function public.israel_week_start(d date default public.israel_today())
returns date
language sql
immutable
as $$
  -- Postgres extract(dow) is 0 for Sunday through 6 for Saturday.
  select d - extract(dow from d)::integer;
$$;

create table if not exists public.weekly_post_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null,
  action text not null check (action in ('edit', 'delete')),
  post_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.weekly_post_changes enable row level security;
revoke all on public.weekly_post_changes from anon, authenticated;

create or replace function public.get_weekly_post_change_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_week date := public.israel_week_start(public.israel_today());
  v_row public.weekly_post_changes;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_row
  from public.weekly_post_changes
  where user_id = v_user and week_start = v_week;

  return jsonb_build_object(
    'week_start', v_week,
    'used', v_row.id is not null,
    'action', v_row.action,
    'post_date', v_row.post_date,
    'used_at', v_row.created_at
  );
end;
$$;

create or replace function public.edit_my_post(
  target_post_id uuid,
  new_photo_path text,
  new_track_id bigint,
  new_track_name text,
  new_artist_name text,
  new_artwork_url text,
  new_preview_url text,
  new_track_view_url text,
  new_caption text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_week date := public.israel_week_start(public.israel_today());
  v_post public.posts;
  v_updated public.posts;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_post
  from public.posts
  where id = target_post_id and user_id = v_user
  for update;

  if v_post.id is null then
    raise exception 'Post not found';
  end if;

  begin
    insert into public.weekly_post_changes (user_id, week_start, action, post_date)
    values (v_user, v_week, 'edit', v_post.post_date);
  exception when unique_violation then
    raise exception 'You already used your weekly post change. It resets Sunday.';
  end;

  update public.posts
  set photo_path = new_photo_path,
      track_id = new_track_id,
      track_name = new_track_name,
      artist_name = new_artist_name,
      artwork_url = new_artwork_url,
      preview_url = new_preview_url,
      track_view_url = new_track_view_url,
      caption = nullif(btrim(coalesce(new_caption, '')), '')
  where id = v_post.id
  returning * into v_updated;

  return jsonb_build_object(
    'post', to_jsonb(v_updated),
    'old_photo_path', v_post.photo_path
  );
end;
$$;

create or replace function public.delete_my_post(target_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := public.israel_today();
  v_week date := public.israel_week_start(v_today);
  v_post public.posts;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_post
  from public.posts
  where id = target_post_id and user_id = v_user
  for update;

  if v_post.id is null then
    raise exception 'Post not found';
  end if;

  begin
    insert into public.weekly_post_changes (user_id, week_start, action, post_date)
    values (v_user, v_week, 'delete', v_post.post_date);
  exception when unique_violation then
    raise exception 'You already used your weekly post change. It resets Sunday.';
  end;

  delete from public.posts where id = v_post.id;

  return jsonb_build_object(
    'deleted', true,
    'photo_path', v_post.photo_path,
    'post_date', v_post.post_date,
    'was_today', v_post.post_date = v_today
  );
end;
$$;

-- Enforce the weekly allowance server-side by disallowing direct deletes on posts.
drop policy if exists "delete own post" on public.posts;
revoke delete on public.posts from authenticated;

revoke all on function public.get_weekly_post_change_status() from anon, public;
revoke all on function public.edit_my_post(uuid, text, bigint, text, text, text, text, text, text) from anon, public;
revoke all on function public.delete_my_post(uuid) from anon, public;
grant execute on function public.israel_week_start(date) to authenticated;
grant execute on function public.get_weekly_post_change_status() to authenticated;
grant execute on function public.edit_my_post(uuid, text, bigint, text, text, text, text, text, text) to authenticated;
grant execute on function public.delete_my_post(uuid) to authenticated;

notify pgrst, 'reload schema';
