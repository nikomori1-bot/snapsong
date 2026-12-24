-- Snapsong Direct Messages: friends-only private replies & DMs.

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid references public.posts (id) on delete set null,
  body text not null check (char_length(trim(body)) > 0 and char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists messages_pair_idx
  on public.messages (sender_id, recipient_id, created_at);
create index if not exists messages_recipient_idx
  on public.messages (recipient_id, sender_id, created_at);

alter table public.messages enable row level security;

drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages
  for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "send message to friend" on public.messages;
create policy "send message to friend" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_friend(auth.uid(), recipient_id)
  );

drop policy if exists "delete own sent messages" on public.messages;
create policy "delete own sent messages" on public.messages
  for delete to authenticated
  using (sender_id = auth.uid());

revoke all on public.messages from anon;
grant select, insert, delete on public.messages to authenticated;

notify pgrst, 'reload schema';
