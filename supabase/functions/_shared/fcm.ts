// Firebase Cloud Messaging sender shared by notify-friends and notify-dm.
import { SignJWT, importPKCS8 } from 'npm:jose@5';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

/** FCM rejects payloads over 4 KB, so keep user-written text short. */
export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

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

/** Sends one notification to every token. `dead` holds only tokens FCM says no longer exist. */
export async function sendPush(
  serviceAccountJson: string,
  tokens: string[],
  notification: { title: string; body: string },
): Promise<{ sent: number; dead: string[] }> {
  const sa = JSON.parse(serviceAccountJson) as ServiceAccount;
  const accessToken = await googleAccessToken(sa);
  let sent = 0;
  const dead: string[] = [];
  await Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification,
            android: { priority: 'HIGH', notification: { channel_id: 'default' } },
          },
        }),
      });
      if (res.ok) {
        sent++;
        return;
      }
      // A 400 can mean a bad payload, which says nothing about the token.
      const body = await res.json().catch(() => null);
      const details: { errorCode?: string }[] = body?.error?.details ?? [];
      if (details.some((d) => d.errorCode === 'UNREGISTERED')) dead.push(token);
      else console.error('FCM send failed', res.status, body?.error?.status);
    }),
  );
  return { sent, dead };
}
