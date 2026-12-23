export function persistDraftPhoto(pickedUri: string, _previousUri?: string | null): string {
  return pickedUri;
}

export function draftPhotoExists(_uri?: string | null): boolean {
  return false;
}

export function deleteDraftPhoto(_uri?: string | null): void {}
