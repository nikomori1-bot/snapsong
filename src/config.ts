// Public values only. Publishable keys and OAuth client IDs are meant to ship inside the app.
// Never put a service_role / secret key here.
export const SUPABASE_URL = 'https://fheszyaprxayejwocajl.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_-W9LyTqumcqYvFGZX_82ZA_VXYSrq9i';

// The "Web application" OAuth client ID from Google Cloud Console (not the Android one).
// Filled in once Google sign-in is set up; see SETUP.md.
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

// Where the newest APK and its version info live (public bucket, written by CI).
export const RELEASE_BASE_URL = `${SUPABASE_URL}/storage/v1/object/public/releases`;

// The iPhone web app. Password-reset links open here on every device.
export const WEB_APP_URL = 'https://nikomori1-bot.github.io/snapsong/';

export const REMINDER_HOUR_ISRAEL = 10;
export const STREAK_REMINDER_HOUR_ISRAEL = 21;
