# Snapsong setup

Values below are not secret unless marked **secret**. Secrets go only into GitHub or Supabase
secret settings, never into the repo or a chat.

| What | Value |
| --- | --- |
| Android package | `com.moristudios.snapsong` |
| Release key SHA-1 | `E7:4D:56:3D:35:28:68:1E:C2:78:F3:47:BA:4B:AF:2E:A3:04:FA:BA` |
| Supabase project ref | `fheszyaprxayejwocajl` |
| Supabase URL | `https://fheszyaprxayejwocajl.supabase.co` |
| Google callback URL | `https://fheszyaprxayejwocajl.supabase.co/auth/v1/callback` |

GitHub settings live at **github.com/nikomori1-bot/snapsong → Settings → Secrets and variables → Actions**.

## 1. Database (by hand)

Paste each new file from `supabase/migrations/` into Supabase → SQL Editor and run it, oldest first,
**before** merging the code that needs it. Nothing applies them automatically.

`bash supabase/tests/run.sh` applies them all to an empty Postgres and checks who can see what.
CI runs it on every pull request.

## 2. Google sign-in (~15 min)

In **console.cloud.google.com**:

1. Create a project called `snapsong`.
2. **APIs & Services → OAuth consent screen**: External, app name `Snapsong`, your email.
   Scopes: leave the defaults (email, profile, openid). Then **Publish app**, otherwise only listed
   test users can sign in.
3. **Credentials → Create credentials → OAuth client ID → Web application**, name `snapsong-web`.
   Authorized redirect URI: the Google callback URL above. Keep the client ID and the
   **client secret (secret)**.
4. **Create credentials → OAuth client ID → Android**: package name and SHA-1 from the table above.

In **Supabase → Authentication → Sign In / Providers → Google**: enable it, paste the web client ID
and the client secret, save.

In **Supabase → Authentication → URL Configuration**, add the iPhone web app to Redirect URLs, or
Google sign-in and password resets can't return to it: `https://nikomori1-bot.github.io/snapsong/`

Password resets need your own SMTP (Supabase → Authentication → Emails). The built-in sender
is limited to a couple of messages an hour.

In **GitHub → Variables** (not Secrets): add `GOOGLE_WEB_CLIENT_ID` = the web client ID.

## 3. "Friend posted" alerts (Firebase, ~10 min)

In **console.firebase.google.com**:

1. Add project → pick the `snapsong` Google Cloud project from step 2.
2. Add app → Android → package `com.moristudios.snapsong` → download `google-services.json`.
   GitHub → Secrets → `GOOGLE_SERVICES_JSON` = the whole file's contents.
3. Project settings → Service accounts → **Generate new private key**: a JSON file (**secret**).
   Supabase → Edge Functions → Secrets → `FCM_SERVICE_ACCOUNT` = the whole file's contents.

## 4. Publishing APKs for friends

GitHub → Secrets:

- `SUPABASE_SERVICE_ROLE_KEY` (**secret**): Supabase → Project Settings → API Keys → the secret /
  service_role key. CI uses it only to upload `latest.json` and the
  newest APK to the public `releases` bucket. Numbered APKs live on GitHub Releases.
- `SUPABASE_ACCESS_TOKEN` (**secret**): supabase.com → Account → Access Tokens. CI uses it to
  deploy the edge functions.

Releases are manual: GitHub → Actions → **Build Android APK** → **Run workflow**. The iPhone web app
still deploys on every push to `main`.

After each build, friends download:
`https://fheszyaprxayejwocajl.supabase.co/storage/v1/object/public/releases/snapsong-latest.apk`
and the app itself offers the update next time it opens.

## Signing key

`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` are GitHub secrets.
Keep the backup copy of the keystore and its password in a password manager. If the key is lost,
every friend must uninstall and reinstall, and Google sign-in needs the new SHA-1.
