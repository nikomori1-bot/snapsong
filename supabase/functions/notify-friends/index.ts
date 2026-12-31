// Sends "<name> posted" push notifications to the poster's friends through Firebase Cloud Messaging.
// Called by the app right after a post is created. Needs the secret FCM_SERVICE_ACCOUNT
// (the Firebase service-account JSON) set in Supabase → Edge Functions → Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SignJWT, importPKCS8 } from 'npm:jose@5';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function googleAccessToken(sa: ServiceAccount): Promise<string> {
  const key = await importPKCS8(sa.private_key, 'RS256');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`Google token request failed: ${res.status}`);
  return (await res.json()).access_token;
}

Deno.serve(async (req) => {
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

  const sa = JSON.parse(saRaw) as ServiceAccount;
  const accessToken = await googleAccessToken(sa);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const name = me?.display_name ?? 'A friend';

  let sent = 0;
  const dead: string[] = [];
  await Promise.all(
    tokens.map(async ({ token }) => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: `${name} posted today`, body: `♪ ${post.track_name} · ${post.artist_name}` },
            android: { priority: 'HIGH', notification: { channel_id: 'default' } },
          },
        }),
      });
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 400) dead.push(token);
    }),
  );
  if (dead.length) await admin.from('push_tokens').delete().in('token', dead);

  return json({ sent });
});
