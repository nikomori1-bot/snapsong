// Sends "<name> posted" push notifications to the poster's friends through Firebase Cloud Messaging.
// Called by the app right after a post is created. Needs the secret FCM_SERVICE_ACCOUNT
// (the Firebase service-account JSON) set in Supabase → Edge Functions → Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { clip, sendPush } from '../_shared/fcm.ts';
import { json, preflight } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const saRaw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  if (!saRaw) return json({ sent: 0, skipped: 'FCM_SERVICE_ACCOUNT not set' });

  const authHeader = req.headers.get('Authorization') ?? '';
  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: userData } = await asUser.auth.getUser();
  const user = userData?.user;
  if (!user) return json({ error: 'Not signed in' }, 401);

  let postId: unknown;
  try {
    postId = (await req.json())?.post_id;
  } catch {
    return json({ error: 'Bad request' }, 400);
  }
  if (typeof postId !== 'string') return json({ error: 'post_id required' }, 400);

  // Only the author can trigger alerts for their own post.
  const { data: post } = await admin
    .from('posts')
    .select('id, user_id, track_name, artist_name')
    .eq('id', postId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!post) return json({ error: 'Post not found' }, 404);

  // Claim the post so calling this again can't notify anyone twice. If the notified_at
  // column hasn't been added yet, claim.error is set and sending carries on.
  const claim = await admin
    .from('posts')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', post.id)
    .is('notified_at', null)
    .select('id');
  if (!claim.error && !claim.data?.length) return json({ sent: 0, skipped: 'already sent' });

  const { data: me } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
  const { data: friendRows } = await admin.from('friendships').select('friend_id').eq('user_id', user.id);
  const friendIds = (friendRows ?? []).map((r) => r.friend_id);
  if (friendIds.length === 0) return json({ sent: 0 });

  // Respect friends' post-alert preference if the column exists; fall back gracefully otherwise.
  let tokens: { token: string }[] | null = null;
  const filtered = await admin
    .from('push_tokens')
    .select('token')
    .in('user_id', friendIds)
    .eq('notify_friend_posts', true);
  if (filtered.error) {
    const fallback = await admin.from('push_tokens').select('token').in('user_id', friendIds);
    tokens = fallback.data;
  } else {
    tokens = filtered.data;
  }
  if (!tokens?.length) return json({ sent: 0 });

  const { sent, dead } = await sendPush(saRaw, tokens.map((t) => t.token), {
    title: `${clip(me?.display_name ?? 'A friend', 64)} posted today`,
    body: `♪ ${clip(post.track_name, 120)} · ${clip(post.artist_name, 80)}`,
  });
  if (dead.length) await admin.from('push_tokens').delete().in('token', dead);

  return json({ sent });
});
