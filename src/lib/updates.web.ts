export type LatestRelease = { versionCode: number; versionName: string; apkUrl: string };

/** PWAs update automatically on reload, so no APK update prompt is needed on web. */
export async function checkForUpdate(): Promise<LatestRelease | null> {
  return null;
}
