/** Perkecil ke maks 640 px, WebP bila browser bisa meng-encode, selain itu JPEG. */
export async function compress(file: Blob): Promise<Blob> {
  const b = await createImageBitmap(file);
  const k = Math.min(1, 640 / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = b.width * k; c.height = b.height * k;
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  const enc = (type: string) => new Promise<Blob | null>(r => c.toBlob(r, type, 0.6));
  const webp = await enc('image/webp');
  const out = webp?.type === 'image/webp' ? webp : await enc('image/jpeg');
  if (!out) throw new Error('encode gagal');
  return out;
}
