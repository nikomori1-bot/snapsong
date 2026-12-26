export type LatestRelease = { versionCode: number; versionName: string; apkUrl: string };

const MY_WEB_BUILD = Number(process.env.EXPO_PUBLIC_WEB_BUILD_ID ?? 0);

/** Checks version.json on GitHub Pages so iOS PWAs can prompt users to reload when a new build deploys. */
export async function checkForUpdate(): Promise<LatestRelease | null> {
  if (!MY_WEB_BUILD || typeof window === 'undefined') return null;
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const latest = (await res.json()) as Partial<LatestRelease>;
    if (typeof latest.versionCode !== 'number') return null;
    if (latest.versionCode > MY_WEB_BUILD) {
      return {
        versionCode: latest.versionCode,
        versionName: latest.versionName ?? '',
        apkUrl: '',
      };
    }
    return null;
  } catch {
    return null;
  }
}
