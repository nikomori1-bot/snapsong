export async function resizeImageToJpegBytes(
  uri: string,
  width: number,
  compress: number,
): Promise<ArrayBuffer> {
  const res = await fetch(uri);
  const blob = await res.blob();

  if (typeof document === 'undefined') {
    return blob.arrayBuffer();
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > width ? width / img.naturalWidth : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob.arrayBuffer();
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', compress),
    );
    return (jpegBlob ?? blob).arrayBuffer();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
