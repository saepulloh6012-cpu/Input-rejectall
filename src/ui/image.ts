export async function compress(file: File, max = 640): Promise<string> {
  const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height))
  const c = document.createElement('canvas')
  c.width = b.width * k; c.height = b.height * k
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
  b.close()
  return c.toDataURL('image/jpeg', 0.6)
}

export async function readBarcode(file: File): Promise<string> {
  const Detector = (window as unknown as { BarcodeDetector: new () => { detect(b: ImageBitmap): Promise<{ rawValue: string }[]> } }).BarcodeDetector
  const r = await new Detector().detect(await createImageBitmap(file))
  if (!r.length) throw new Error('kosong')
  return r[0].rawValue
}
