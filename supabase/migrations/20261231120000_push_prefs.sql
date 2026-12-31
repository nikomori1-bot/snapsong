-- Per-token notification preference flags so users can toggle friend-post alerts
-- and direct message alerts independently while sharing one FCM push token.

alter table public.push_tokens
  add column if not exists notify_friend_posts boolean not null default true,
  add column if not exists notify_dms boolean not null default true;

notify pgrst, 'reload schema';
