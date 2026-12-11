import * as Application from 'expo-application';
import { RELEASE_BASE_URL } from '../config';

export type LatestRelease = { versionCode: number; versionName: string; apkUrl: string };

/** Returns the newer release if one is published, otherwise null. */
export async function checkForUpdate(): Promise<LatestRelease | null> {
  try {
    const res = await fetch(`${RELEASE_BASE_URL}/latest.json?t=${Date.now()}`);
    if (!res.ok) return null;
    const latest = (await res.json()) as LatestRelease;
    const mine = Number(Application.nativeBuildVersion ?? 0);
    return latest.versionCode > mine ? latest : null;
  } catch {
    return null;
  }
}
