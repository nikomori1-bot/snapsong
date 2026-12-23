import { File, Paths } from 'expo-file-system';

export function persistDraftPhoto(pickedUri: string, previousUri?: string | null): string {
  try {
    const dest = new File(Paths.document, `snapsong-draft-${Date.now()}.jpg`);
    new File(pickedUri).copy(dest);
    if (previousUri && previousUri.includes('snapsong-draft-')) {
      const old = new File(previousUri);
      if (old.exists) old.delete();
    }
    return dest.uri;
  } catch {
    return pickedUri;
  }
}

export function draftPhotoExists(uri?: string | null): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export function deleteDraftPhoto(uri?: string | null): void {
  if (!uri || !uri.includes('snapsong-draft-')) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Ignore cleanup errors.
  }
}
