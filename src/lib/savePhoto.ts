import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';

export async function savePhotoToDevice(photoUrl: string): Promise<{ text: string; ok: boolean }> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) {
    return { text: 'Photo library permission is needed to save.', ok: false };
  }
  const target = new File(Paths.cache, `snapsong-${Date.now()}.jpg`);
  const downloaded = await File.downloadFileAsync(photoUrl, target, { idempotent: true });
  await MediaLibrary.Asset.create(downloaded.uri);
  return { text: 'Saved to gallery', ok: true };
}
