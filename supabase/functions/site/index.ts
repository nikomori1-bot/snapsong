// Public website for Snapsong: Home page, Privacy Policy, Terms of Service, and Logo.
// Deployed with --no-verify-jwt so Google OAuth Branding and friends can open it directly.
import { LOGO_BASE64 } from './logo.ts';

const APK_URL = 'https://fheszyaprxayejwocajl.supabase.co/storage/v1/object/public/releases/snapsong-latest.apk';
const BASE_PATH = '/functions/v1/site';

const logoBytes = () => Uint8Array.from(atob(LOGO_BASE64), (c) => c.charCodeAt(0));

const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="icon" type="image/png" href="${BASE_PATH}/logo.png" />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0B0B0C;
      color: #F4F2EE;
      line-height: 1.6;
    }
    main {
      max-width: 680px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }
    header {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 28px;
    }
    header img { width: 48px; height: 48px; border-radius: 12px; }
    header a { color: #F4F2EE; text-decoration: none; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
    h1 { font-size: 32px; letter-spacing: -0.8px; margin: 0 0 12px; }
    h2 { font-size: 18px; margin: 28px 0 8px; color: #FFB547; }
    p, li { color: #D4D1CA; font-size: 15px; }
    .dim { color: #9C9A95; font-size: 14px; }
    .cta {
      display: inline-block;
      margin-top: 12px;
      background: #FFB547;
      color: #0B0B0C;
      font-weight: 700;
      text-decoration: none;
      padding: 12px 22px;
      border-radius: 14px;
    }
    .card {
      background: #17171A;
      border-radius: 18px;
      padding: 20px;
      margin-top: 24px;
    }
    footer {
      margin-top: 48px;
      padding-top: 20px;
      border-top: 1px solid #222226;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 14px;
    }
    footer a { color: #9C9A95; text-decoration: none; }
    footer a:hover { color: #F4F2EE; }
  </style>
</head>
<body>
  <main>
    <header>
      <img src="${BASE_PATH}/logo.png" alt="Snapsong logo" />
      <a href="${BASE_PATH}">snapsong</a>
    </header>
    ${body}
    <footer>
      <a href="${BASE_PATH}">Home</a>
      <a href="${BASE_PATH}/privacy">Privacy Policy</a>
      <a href="${BASE_PATH}/terms">Terms of Service</a>
      <a href="${BASE_PATH}/logo.png">Logo PNG</a>
    </footer>
  </main>
</body>
</html>`;

const HOME = page(
  'Snapsong — One photo and one song a day',
  `<h1>One photo and one song a day.</h1>
  <p>Snapsong is a simple private app for sharing one daily photo paired with a 30-second song preview with close friends. Every day rolls over at midnight Israel time.</p>
  <a class="cta" href="${APK_URL}">Download Android APK</a>
  <div class="card">
    <h2 style="margin-top:0">How it works</h2>
    <ul>
      <li><strong>Today:</strong> Swipe through your friends' photo + song picks from today.</li>
      <li><strong>Post:</strong> Take or pick one photo and choose a song preview powered by Apple's iTunes Search API.</li>
      <li><strong>History:</strong> Browse everything you have shared over time.</li>
      <li><strong>Friends:</strong> Add friends mutually using a QR code, friend code, or invite link.</li>
    </ul>
  </div>
  <p class="dim" style="margin-top:20px">Snapsong is free, has no ads, and does not sell personal data.</p>`,
);

const PRIVACY = page(
  'Privacy Policy — Snapsong',
  `<h1>Privacy Policy</h1>
  <p class="dim">Last updated: December 22, 2026</p>
  <p>Snapsong ("we", "our", "the app") is a private photo-and-song sharing app for friends. This policy explains what data we collect and how we use it.</p>
  <h2>Information we collect</h2>
  <ul>
    <li><strong>Account information:</strong> When you sign in with Google or email, we store your email address, display name, and optional profile photo URL to identify your account.</li>
    <li><strong>Photos &amp; posts:</strong> The daily photos you upload and the song metadata you select (track name, artist name, cover art URL, and 30-second preview URL from Apple's iTunes Search API).</li>
    <li><strong>Friendships:</strong> The list of mutual friends you add by code, QR code, or invite link.</li>
    <li><strong>Notification tokens:</strong> Your device's Firebase Cloud Messaging (FCM) push token so we can notify you when a friend posts.</li>
  </ul>
  <h2>How we use information</h2>
  <ul>
    <li>To let you sign in, upload your daily post, and view posts shared by your mutual friends.</li>
    <li>To deliver optional push notifications when a friend posts and local daily reminders.</li>
    <li>We do <strong>not</strong> show ads, track you across other apps, or sell or rent your data to third parties.</li>
  </ul>
  <h2>Storage &amp; access</h2>
  <p>Your account, friendships, posts, and private photos are hosted on Supabase with row-level security so only you and your mutual friends can view your posts and photos.</p>
  <h2>Third-party services</h2>
  <ul>
    <li><strong>Supabase</strong> for authentication, database, private photo storage, and edge functions.</li>
    <li><strong>Google Sign-In</strong> (optional) for authentication.</li>
    <li><strong>Firebase Cloud Messaging</strong> for push notifications.</li>
    <li><strong>Apple iTunes Search API</strong> to search songs and play 30-second previews.</li>
  </ul>
  <h2>Data deletion</h2>
  <p>You can sign out at any time, remove friends inside the app, or request full deletion of your account and uploaded photos by contacting the app administrator at <strong>nikomori1@gmail.com</strong>.</p>`,
);

const TERMS = page(
  'Terms of Service — Snapsong',
  `<h1>Terms of Service</h1>
  <p class="dim">Last updated: December 22, 2026</p>
  <p>By using Snapsong, you agree to these simple terms:</p>
  <ul>
    <li><strong>Be respectful:</strong> Only share photos you have the right to share and do not post illegal, abusive, or harmful content.</li>
    <li><strong>Private friends app:</strong> Snapsong is provided free of charge "as is" for personal use with friends. Features or availability may change at any time.</li>
    <li><strong>Music previews:</strong> Song search results, artwork, and 30-second audio previews are provided directly by Apple's iTunes Search API and belong to their respective rights holders.</li>
    <li><strong>Accounts:</strong> You are responsible for keeping your account credentials secure and may stop using the app at any time.</li>
  </ul>
  <p>Questions? Contact <strong>nikomori1@gmail.com</strong>.</p>`,
);

Deno.serve((req) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  const html = (body: string) =>
    new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    });

  if (path.endsWith('/logo.png')) {
    return new Response(logoBytes(), {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
    });
  }
  if (path.endsWith('/privacy')) return html(PRIVACY);
  if (path.endsWith('/terms')) return html(TERMS);
  return html(HOME);
});
