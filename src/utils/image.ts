/** Largest side of a stored logo, in pixels. */
export const LOGO_MAX_SIZE = 512;
/** Keep stored logos small: they live inside a Firestore document (1 MB limit) until F2-04. */
export const LOGO_MAX_BYTES = 300 * 1024;
/**
 * Signature and stamp images (F4-03) are kept smaller: the public copy of an
 * invoice holds every image of the business in one document, next to the logo
 * and QRIS.
 */
export const SIGNATURE_MAX_SIZE = 400;
export const SIGNATURE_MAX_BYTES = 80 * 1024;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar tidak bisa dibaca.'));
    img.src = src;
  });

const readAsDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('File tidak bisa dibaca.'));
    reader.readAsDataURL(file);
  });

/** Approximate decoded size of a data URL. */
export const dataUrlBytes = (dataUrl: string) => Math.ceil(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

/**
 * Scales an image down to fit `maxSize` and returns it as a data URL.
 * PNG/WebP/SVG stay PNG (keeps transparency); photos become JPEG. If the result is
 * still larger than `maxBytes`, it is re-encoded as smaller JPEG/WebP until it fits.
 */
export const resizeImageToDataUrl = async (
  file: File,
  maxSize = LOGO_MAX_SIZE,
  maxBytes = LOGO_MAX_BYTES
): Promise<string> => {
  const src = await readAsDataUrl(file);
  const img = await loadImage(src);
  const ratio = Math.min(1, maxSize / Math.max(img.naturalWidth || maxSize, img.naturalHeight || maxSize));
  const width = Math.max(1, Math.round((img.naturalWidth || maxSize) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || maxSize) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;

  const keepAlpha = /image\/(png|webp|svg\+xml|gif)/.test(file.type);
  if (!keepAlpha) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  let out = canvas.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', 0.9);
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    if (dataUrlBytes(out) <= maxBytes) break;
    out = canvas.toDataURL(keepAlpha ? 'image/webp' : 'image/jpeg', quality);
  }
  if (dataUrlBytes(out) > maxBytes) throw new Error('Gambar terlalu besar. Coba gambar yang lebih sederhana.');
  return out;
};

/**
 * Small data URL for any stored image value (data URL, same-origin path or URL),
 * scaled down when it is too large to keep as an asset.
 */
export const imageSrcToDataUrl = async (src: string, maxBytes = LOGO_MAX_BYTES): Promise<string> => {
  if (src.startsWith('data:') && dataUrlBytes(src) <= maxBytes) return src;
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Gambar tidak ditemukan (${response.status}).`);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('Bukan file gambar.');
  return resizeImageToDataUrl(new File([blob], 'logo', { type: blob.type }));
};
