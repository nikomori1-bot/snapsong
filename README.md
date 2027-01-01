# Snapsong

One photo and one song a day, shared with friends. Android app (Expo / React Native) on Supabase.

- **Today**: swipe through friends' posts from today; each one plays its song's 30-second preview.
- **Post**: one photo (camera or gallery) plus one song (Apple's iTunes Search API), both required.
  One post per person per day; the day rolls over at midnight Israel time, enforced by the database.
- **History**: everything you've posted.
- **Friends**: add by QR code, friend code or invite link. The other person has to accept.
- Reminders at 10:00 and 21:00 Israel time if you haven't posted; push alerts for posts and
  messages (Android only).

The iPhone web app deploys on every push to `main`; Android APKs are released by hand from GitHub
Actions. Setup steps: [SETUP.md](SETUP.md).

```bash
npm ci
npx tsc --noEmit
npm test
```
