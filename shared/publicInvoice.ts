/**
 * Public invoice links (F5-03). Shared by the app and Cloud Functions.
 *
 * An invoice that has a `publicToken` is mirrored by the function
 * syncPublicInvoice to `publicInvoices/{token}`, which anyone can get (never
 * list) by its exact token. Only the fields below are copied: nothing internal
 * (who created it, the customer list link, view tracking) leaves the workspace.
 *
 * Self-contained on purpose: functions/ compiles shared/ on its own.
 */

/** 32 letters and digits: about 190 random bits, not guessable. */
export const PUBLIC_TOKEN_LENGTH = 32;
export const PUBLIC_TOKEN_PATTERN = /^[A-Za-z0-9]{32}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const isPublicToken = (value: unknown): value is string => typeof value === 'string' && PUBLIC_TOKEN_PATTERN.test(value);

/**
 * A new random token. `random` fills a byte array, e.g. crypto.getRandomValues;
 * bytes are drawn again when above the largest multiple of 62, so every
 * character is equally likely.
 */
export const newPublicToken = (random: (bytes: Uint8Array) => Uint8Array): string => {
  let out = '';
  while (out.length < PUBLIC_TOKEN_LENGTH) {
    for (const b of random(new Uint8Array(48))) {
      if (b < 248 && out.length < PUBLIC_TOKEN_LENGTH) out += ALPHABET[b % 62];
    }
  }
  return out;
};

export const INVOICE_TEMPLATES = ['modern', 'professional', 'classic', 'minimal'] as const;

/** Invoice fields shown on the public page. */
export const PUBLIC_INVOICE_FIELDS = [
  'invoiceNumber', 'date', 'dueDate', 'customer', 'business', 'items', 'notes', 'terms', 'status',
  'subtotal', 'taxTotal', 'total', 'downPaymentMode', 'downPaymentPercentage', 'downPaymentAmount', 'balanceDue', 'amountPaid',
  'invoiceType', 'parentInvoiceNumber', 'currency', 'language', 'template', 'updatedAt',
] as const;

/** Images of the business as a visitor can load them (data URLs or https URLs, '' for none). */
export interface PublicImages {
  logo: string;
  qris?: string;
  signature?: string;
  stamp?: string;
}

/** Images of the business that stand in for the stored refs, besides the logo (always replaced). */
const OPTIONAL_IMAGES = ['qris', 'signature', 'stamp'] as const;

/**
 * Most characters the images of one public copy may take together: the copy
 * is a single Firestore document (1 MiB). Past it, the signature and stamp are
 * left out first; the logo and QRIS were always allowed to fill it.
 */
export const PUBLIC_IMAGES_MAX_CHARS = 900_000;

/** The images trimmed to the budget: the stamp goes first, then the signature. */
export const fitPublicImages = (images: PublicImages, max = PUBLIC_IMAGES_MAX_CHARS): PublicImages => {
  const out = { ...images };
  const size = () => [out.logo, out.qris, out.signature, out.stamp].reduce((n, v) => n + (v?.length ?? 0), 0);
  for (const key of ['stamp', 'signature'] as const) if (size() > max && out[key]) out[key] = '';
  return out;
};

/**
 * The public copy of an invoice: only the listed fields, with the business's
 * images (logo, QRIS, signature, stamp) replaced by the given ones.
 */
export const publicInvoiceData = (invoice: Record<string, unknown>, images: PublicImages): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const key of PUBLIC_INVOICE_FIELDS) if (invoice[key] !== undefined) out[key] = invoice[key];
  const business = (invoice.business ?? {}) as Record<string, unknown>;
  const replaced: Record<string, string> = { logo: images.logo };
  for (const key of OPTIONAL_IMAGES) if (key in business) replaced[key] = images[key] ?? '';
  out.business = { ...business, ...replaced };
  return out;
};
