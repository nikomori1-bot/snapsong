set client_min_messages = warning;
create function public.ok(cond boolean, what text) returns void language plpgsql as
  $$ begin if cond is not true then raise exception 'FAILED: %', what; end if; end $$;
-- Runs a statement that must be refused, for the expected reason.
create function public.refused(stmt text, pattern text, what text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm ~* pattern then return; end if;
    raise exception 'FAILED: % (wrong error: %)', what, sqlerrm;
  end;
  raise exception 'FAILED: % (was allowed)', what;
end $$;

-- a and b are friends; c is a stranger.
\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
insert into auth.users (id, raw_user_meta_data) values
  (:'a', '{"name":"A","picture":"https://lh3.googleusercontent.com/a/x"}'),
  (:'b', jsonb_build_object('full_name', repeat('N', 500), 'picture', 'https://evil.example/p.png')),
  (:'c', '{}');
select ok((select avatar_url is not null from profiles where id = :'a'), 'Google avatar kept');
select ok((select avatar_url is null and length(display_name) = 64 from profiles where id = :'b'), 'sign-up survives a long name and bad avatar');
insert into friendships (user_id, friend_id) values (:'a', :'b'), (:'b', :'a');
alter table posts disable trigger user;
insert into posts (user_id, post_date, photo_path, track_id, track_name, artist_name, preview_url)
select :'a', israel_today() - d, :'a' || '/' || f, 1, 't', 'a', 'https://audio-ssl.itunes.apple.com/p.m4a'
from (values (100, 'old.jpg'), (2, 'new.jpg')) v(d, f);
alter table posts enable trigger user;
insert into storage.objects (bucket_id, name) values
  ('photos', :'a' || '/old.jpg'), ('photos', :'a' || '/new.jpg'), ('photos', :'a' || '/orphan.jpg');
create function public.files() returns text language sql as
  $$ select coalesce(string_agg(split_part(name, '/', 2), ',' order by name), '') from storage.objects $$;

-- Photos follow post visibility.
set role authenticated;
set request.jwt.claim.sub = :'b';
select ok(files() = 'new.jpg', 'friend without a card sees only recent photos');
set request.jwt.claim.sub = :'c';
select ok(files() = '', 'stranger sees no photos');
set request.jwt.claim.sub = :'a';
select ok(files() = 'new.jpg,old.jpg,orphan.jpg', 'owner sees own photos');
insert into access_cards (owner_id, viewer_id) values (:'a', :'b');
set request.jwt.claim.sub = :'b';
select ok(files() = 'new.jpg,old.jpg', 'Access Card unlocks old photos, not stray files');
select ok((get_profile_stats(:'a') ->> 'total_posts')::int = 2, 'stats work');

-- The friend graph is private.
set request.jwt.claim.sub = :'c';
select ok(not is_friend(:'a', :'b'), 'stranger cannot probe friendships');
set role anon;
select refused(format('select is_friend(%L, %L)', :'a', :'b'), 'permission denied', 'anon is_friend');
set role authenticated;

-- Input limits.
set request.jwt.claim.sub = :'b';
create function pg_temp.post(path text, track text, url text, cap text) returns text language sql as $$
  select format('insert into posts (user_id, photo_path, track_id, track_name, artist_name, preview_url, caption) values (auth.uid(), %L, 1, %L, ''a'', %L, %L)', path, track, url, cap) $$;
\set mine '00000000-0000-0000-0000-00000000000b/p.jpg'
\set apple 'https://audio-ssl.itunes.apple.com/p.m4a'
select refused(pg_temp.post(:'mine', 't', 'https://evil.example/x.m4a', null), 'posts_apple_urls', 'foreign preview');
select refused(pg_temp.post(:'mine', 't', 'https://apple.com.evil.example/x', null), 'posts_apple_urls', 'lookalike preview');
select refused(pg_temp.post(:'mine', repeat('x', 501), :'apple', null), 'posts_text_limits', 'long track');
select refused(pg_temp.post(:'mine', 't', :'apple', repeat('c', 281)), 'posts_text_limits', 'long caption');
select refused(pg_temp.post(:'a' || '/old.jpg', 't', :'apple', null), 'posts_photo_in_own_folder', 'photo from another folder');
select refused($$update profiles set avatar_url = 'https://evil.example/a.png' where id = auth.uid()$$, 'profiles_limits', 'foreign avatar');

-- Deleting is always allowed; posting again costs the weekly change, once.
select pg_temp.post(:'mine', 't', :'apple', 'hi') as stmt \gset
:stmt;
select ok((delete_my_post((select id from posts where user_id = auth.uid())) ->> 'can_repost')::boolean, 'first delete leaves a repost');
:stmt;
select ok(not (delete_my_post((select id from posts where user_id = auth.uid())) ->> 'can_repost')::boolean, 'second delete allowed, no repost left');
select refused(:'stmt', 'post again tomorrow', 'second repost');

-- A shared phone's push token follows whoever is signed in.
select register_push_token('PHONE', true, false);
set request.jwt.claim.sub = :'c';
select register_push_token('PHONE', true, true);
select ok((select count(*) = 1 from push_tokens where user_id = auth.uid()), 'token moved to the new account');

-- Blocking and reporting.
set request.jwt.claim.sub = :'b';
insert into messages (sender_id, recipient_id, body) values (auth.uid(), :'a', 'hey');
insert into comments (post_id, user_id, body)
  select id, auth.uid(), 'rude' from posts where photo_path = :'a' || '/new.jpg';
set request.jwt.claim.sub = :'a';
select report_user(:'b', (select id from comments limit 1));
select block_user(:'b');
select ok((select count(*) = 0 from messages) and (select count(*) = 0 from comments), 'blocked person''s messages and comments hidden');
select ok((select count(*) = 1 from my_blocked_users()), 'blocked list');
select refused('select * from reports', 'permission denied', 'reports are private');
set request.jwt.claim.sub = :'b';
select ok((select count(*) = 0 from friendships) and files() = '', 'block ends friendship and photo access');
select refused(format('select send_friend_request_by_id(%L)', :'a'), 'No account matches', 'blocked person cannot re-request');
set request.jwt.claim.sub = :'a';
select unblock_user(:'b');
select ok(send_friend_request_by_id(:'b') ->> 'status' = 'requested', 'requests work after unblocking');

-- Deleting the auth user removes everything they own, but keeps reports.
reset role;
select ok((select details = 'rude' from reports), 'report keeps a copy of the comment');
delete from auth.users where id = :'a';
select ok((select count(*) = 0 from posts) and (select count(*) = 1 from reports), 'account deletion cascades');
