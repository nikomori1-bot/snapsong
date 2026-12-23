-- Snapsong friend profile stats RPC: lets you and your friends see
-- days in the app, current daily post streak, and total post count
-- without exposing past post history (which still requires an Access Card).

create or replace function public.get_profile_stats(target_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := public.israel_today();
  v_created_at timestamptz;
  v_days_in_app integer := 1;
  v_total_posts integer := 0;
  v_streak integer := 0;
  v_anchor date;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if auth.uid() <> target_user and not public.is_friend(auth.uid(), target_user) then
    raise exception 'Not friends';
  end if;

  select created_at into v_created_at
  from public.profiles
  where id = target_user;

  if v_created_at is not null then
    v_days_in_app := greatest(1, (v_today - (v_created_at at time zone 'Asia/Jerusalem')::date) + 1);
  end if;

  select count(*)::integer into v_total_posts
  from public.posts
  where user_id = target_user;

  -- Anchor streak on today if posted today, otherwise yesterday so the streak
  -- stays alive until midnight Israel time.
  if exists (
    select 1 from public.posts
    where user_id = target_user and post_date = v_today
  ) then
    v_anchor := v_today;
  elsif exists (
    select 1 from public.posts
    where user_id = target_user and post_date = v_today - 1
  ) then
    v_anchor := v_today - 1;
  else
    v_anchor := null;
  end if;

  if v_anchor is not null then
    with dates as (
      select distinct post_date
      from public.posts
      where user_id = target_user and post_date <= v_anchor
    ),
    numbered as (
      select post_date,
             row_number() over (order by post_date desc) as rn
      from dates
    )
    select count(*)::integer into v_streak
    from numbered
    where post_date = v_anchor - (rn - 1)::integer;
  end if;

  return jsonb_build_object(
    'days_in_app', v_days_in_app,
    'current_streak', v_streak,
    'total_posts', v_total_posts
  );
end;
$$;

revoke all on function public.get_profile_stats(uuid) from anon;
grant execute on function public.get_profile_stats(uuid) to authenticated;

notify pgrst, 'reload schema';
