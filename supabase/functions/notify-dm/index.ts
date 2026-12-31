// Sends a push notification to the recipient when a friend sends a direct message.
// Called by the app right after a message is inserted. Uses FCM_SERVICE_ACCOUNT.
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

  let messageId: unknown;
  try {
    messageId = (await req.json())?.message_id;
  } catch {
    return json({ error: 'Bad request' }, 400);
  }
  if (typeof messageId !== 'string') return json({ error: 'message_id required' }, 400);

  // Only the sender can trigger a DM notification for their own message.
  const { data: msg } = await admin
    .from('messages')
    .select('id, sender_id, recipient_id, body, post_id')
    .eq('id', messageId)
    .eq('sender_id', user.id)
    .maybeSingle();
  if (!msg) return json({ error: 'Message not found' }, 404);

  const { data: me } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  // Respect recipient's DM alert preference if the column exists; fall back gracefully otherwise.
  let tokens: { token: string }[] | null = null;
  const filtered = await admin
    .from('push_tokens')
    .select('token')
    .eq('user_id', msg.recipient_id)
    .eq('notify_dms', true);
  if (filtered.error) {
    const fallback = await admin
      .from('push_tokens')
      .select('token')
      .eq('user_id', msg.recipient_id);
    tokens = fallback.data;
  } else {
    tokens = filtered.data;
  }
  if (!tokens?.length) return json({ sent: 0 });

  const sa = JSON.parse(saRaw) as ServiceAccount;
  const accessToken = await googleAccessToken(sa);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const name = me?.display_name ?? 'A friend';
  const snippet = msg.body.length > 120 ? `${msg.body.slice(0, 117)}…` : msg.body;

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
            notification: {
              title: msg.post_id ? `${name} replied to your post` : name,
              body: snippet,
            },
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
