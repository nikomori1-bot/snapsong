export async function savePhotoToDevice(photoUrl: string): Promise<{ text: string; ok: boolean }> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { text: 'Unable to save on this device.', ok: false };
  }
  try {
    const res = await fetch(photoUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `snapsong-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { text: 'Saved to Downloads', ok: true };
  } catch {
    window.open(photoUrl, '_blank', 'noopener');
    return { text: 'Opened image — hold to save', ok: true };
  }
}
