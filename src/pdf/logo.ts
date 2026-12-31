/**
 * Largest side of an image drawn for a PDF, in pixels: sharp for the logo
 * (36pt high) and keeps a QRIS code (78pt) scannable.
 */
const PDF_LOGO_MAX_PX = 512;

/** True when the PDF renderer can embed the data URL as it is. */
export const isEmbeddableDataUrl = (src: string) => /^data:image\/(png|jpe?g);/i.test(src);

/** A logo that does not load in time is left out rather than holding up the PDF. */
const LOAD_TIMEOUT_MS = 5000;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => reject(new Error('Logo took too long to load')), LOAD_TIMEOUT_MS);
    // Needed to draw remote logos (older versions) onto the canvas; not for data URLs.
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Logo could not be loaded'));
    };
    img.src = src;
  });

/**
 * An image (logo, QRIS) as a PNG or JPEG data URL the PDF renderer can embed. WebP, SVG,
 * GIF and plain URLs (logos of older versions) are drawn onto a canvas and
 * turned into PNG. Returns '' when the logo cannot be loaded: the PDF is then
 * made without it rather than failing.
 */
export const pdfLogo = async (src: string): Promise<string> => {
  if (!src) return '';
  if (isEmbeddableDataUrl(src) && src.length < 400_000) return src;
  try {
    const img = await loadImage(src);
    const w = img.naturalWidth || PDF_LOGO_MAX_PX;
    const h = img.naturalHeight || PDF_LOGO_MAX_PX;
    const ratio = Math.min(1, PDF_LOGO_MAX_PX / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch (error) {
    console.error('Logo left out of the PDF', error);
    return '';
  }
};
