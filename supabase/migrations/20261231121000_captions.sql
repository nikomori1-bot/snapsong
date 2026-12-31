-- Add optional caption column to posts (up to 280 characters).
alter table public.posts
  add column if not exists caption text;

notify pgrst, 'reload schema';
