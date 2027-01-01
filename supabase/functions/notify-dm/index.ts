// Sends a push notification to the recipient when a friend sends a direct message.
// Called by the app right after a message is inserted. Uses FCM_SERVICE_ACCOUNT.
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

  // Claim the message so calling this again can't notify anyone twice. If the notified_at
  // column hasn't been added yet, claim.error is set and sending carries on.
  const claim = await admin
    .from('messages')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', msg.id)
    .is('notified_at', null)
    .select('id');
  if (!claim.error && !claim.data?.length) return json({ sent: 0, skipped: 'already sent' });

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

  const name = clip(me?.display_name ?? 'A friend', 64);
  const { sent, dead } = await sendPush(saRaw, tokens.map((t) => t.token), {
    title: msg.post_id ? `${name} replied to your post` : name,
    body: clip(msg.body, 120),
  });
  if (dead.length) await admin.from('push_tokens').delete().in('token', dead);

  return json({ sent });
});
