// Public info endpoints for Snapsong: Home, Privacy Policy, Terms of Service, and Logo PNG.
// Supabase Edge Functions rewrite text/html responses to text/plain on *.supabase.co, so text
// pages are served as clean, human-readable plain text (no raw HTML tags).
import { LOGO_BASE64 } from './logo.ts';

const APK_URL = 'https://fheszyaprxayejwocajl.supabase.co/storage/v1/object/public/releases/snapsong-latest.apk';
const BASE_URL = 'https://fheszyaprxayejwocajl.supabase.co/functions/v1/site';

const logoBytes = () => Uint8Array.from(atob(LOGO_BASE64), (c) => c.charCodeAt(0));

const HOME = `SNAPSONG — One photo and one song a day
======================================

Snapsong is a free private Android app for sharing one daily photo paired with
a 30-second song preview with friends. Every posting day rolls over at midnight
Israel time.

Download Android APK:
${APK_URL}

How it works:
- Today: Swipe through friends' photo + song picks from today.
- Post: Take or pick one photo and choose a song preview via Apple's free iTunes Search API.
- History: Browse everything you have shared over time.
- Friends: Add friends mutually using a QR code, friend code, or invite link.

Snapsong is free, has no ads, and does not sell personal data.

Links:
- Privacy Policy:   ${BASE_URL}/privacy
- Terms of Service: ${BASE_URL}/terms
- Logo PNG:         ${BASE_URL}/logo.png
- Contact:          nikomori1@gmail.com
`;

const PRIVACY = `PRIVACY POLICY — SNAPSONG
=========================
Last updated: January 1, 2027

Snapsong ("we", "our", "the app") is a private photo-and-song sharing app for
friends. This policy explains what data we collect and how we use it.

1. Information we collect
- Account information: When you sign in with Google or email, we store your email
  address, display name, and optional profile photo URL to identify your account.
- Photos & posts: The daily photos you upload and the song metadata you select
  (track name, artist name, cover art URL, and 30-second preview URL from Apple's
  iTunes Search API), plus optional captions.
- Comments, likes & direct messages: What you write or like, who it was sent to, and
  when. Direct messages are private to the two people in the chat, but they are not
  end-to-end encrypted.
- Friendships: The list of mutual friends you add by code, QR code, or invite link.
- Access Cards, blocks & reports: Who you gave your full history to, who you blocked,
  and any reports you send, including a copy of a reported comment. Reports are kept
  after an account is deleted, without the deleted person's identity.
- Notification tokens: Your device's Firebase Cloud Messaging (FCM) push token so
  we can notify you when a friend posts or messages you.

2. How we use information
- To let you sign in, upload your daily post, and view posts shared by mutual friends.
- To deliver optional push notifications when a friend posts and local daily reminders.
- We do NOT show ads, track you across other apps, or sell or rent your data.

3. Storage & access
Your account, friendships, posts, and private photos are hosted on Supabase with
row-level security. Friends can see your last 7 days of posts. Only friends you give an
Access Card can see older ones. People who can see a post can also see its comments, and
the names and profile pictures of the people who wrote them. Profile pictures are stored
at public web addresses.

4. Third-party services
- Supabase (authentication, database, private photo storage, edge functions)
- Google Sign-In (optional authentication)
- Firebase Cloud Messaging (push notifications)
- Apple iTunes Search API (song search and 30-second previews)

5. Data deletion & contact
You can delete any post at any time, remove or block friends, and permanently delete your
account, photos, comments and messages in Settings -> Delete account. Questions? Email nikomori1@gmail.com.
`;

const TERMS = `TERMS OF SERVICE — SNAPSONG
===========================
Last updated: December 22, 2026

By using Snapsong, you agree to these simple terms:

1. Be respectful: Only share photos you have the right to share and do not post
   illegal, abusive, or harmful content.
2. Private friends app: Snapsong is provided free of charge "as is" for personal
   use with friends. Features or availability may change at any time.
3. Music previews: Song search results, artwork, and 30-second audio previews are
   provided directly by Apple's iTunes Search API and belong to their respective
   rights holders.
4. Accounts: You are responsible for keeping your account credentials secure and
   may stop using the app at any time.

Questions? Email nikomori1@gmail.com.
`;

Deno.serve((req) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  const text = (body: string) =>
    new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    });

  if (path.endsWith('/logo.png')) {
    return new Response(logoBytes(), {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
    });
  }
  if (path.endsWith('/privacy')) return text(PRIVACY);
  if (path.endsWith('/terms')) return text(TERMS);
  return text(HOME);
});
