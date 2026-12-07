/**
 * "Saya sudah bayar": a customer tells the business, from the public link,
 * that they paid, with a proof of transfer. Shared by the app and Cloud
 * Functions.
 *
 * A claim is a document in
 * `organizations/{orgId}/invoices/{invoiceId}/claims/{claimId}`, written only
 * by the server (submitPaymentClaim). A member who may edit invoices then
 * accepts it, which records it as a payment, or rejects it
 * (resolvePaymentClaim). The invoice's `pendingClaims` counts the claims
 * still waiting.
 *
 * Self-contained on purpose: functions/ compiles shared/ on its own.
 */

/** How a customer can say they paid: the ways to pay a business remotely. */
export const CLAIM_METHODS = ['transfer', 'qris', 'ewallet', 'other'] as const;
export type ClaimMethod = (typeof CLAIM_METHODS)[number];

export const CLAIM_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/** Claims of one invoice waiting at the same time; more is spam, not payment. */
export const MAX_PENDING_CLAIMS = 3;
/** Claims of one invoice over its life. */
export const MAX_CLAIMS_PER_INVOICE = 20;
/** Shortest time between two claims for one invoice. */
export const CLAIM_INTERVAL_MS = 60_000;

/** Files a proof of transfer can be: a photo, a screenshot or a PDF receipt. */
export const CLAIM_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'] as const;

export interface ClaimInput {
  amount: number;
  /** YYYY-MM-DD, the day the customer paid. */
  date: string;
  method: ClaimMethod;
  /** Name on the paying account, to find the transfer in the bank statement. */
  payerName?: string;
  note?: string;
}

export interface ClaimRecord extends ClaimInput {
  status: ClaimStatus;
  /** Storage path of the proof file, if one was sent. */
  proofPath?: string;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  /** The payment recorded when the claim was accepted. */
  paymentId?: string;
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/**
 * What is wrong with a claim, in the invoice's language, or null when it can
 * be sent. `balance` is what is still to pay; `today` is YYYY-MM-DD.
 */
export const claimProblem = (input: Partial<ClaimInput>, balance: number, today: string, english = false): string | null => {
  const amount = input.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return english ? 'Enter the amount you paid.' : 'Isi jumlah yang dibayar.';
  }
  if (amount > balance + 0.005) return english ? 'The amount is more than the balance due.' : 'Jumlahnya melebihi sisa tagihan.';
  // A day of slack: the customer's date may be ahead of the server's.
  if (!isDate(input.date) || input.date > nextDay(today)) {
    return english ? 'Enter the date you paid.' : 'Isi tanggal pembayaran.';
  }
  if (!CLAIM_METHODS.includes(input.method as ClaimMethod)) return english ? 'Choose how you paid.' : 'Pilih cara pembayaran.';
  if (input.payerName !== undefined && (typeof input.payerName !== 'string' || input.payerName.length > 120)) {
    return english ? 'The name is too long.' : 'Nama terlalu panjang.';
  }
  if (input.note !== undefined && (typeof input.note !== 'string' || input.note.length > 500)) {
    return english ? 'The note is too long.' : 'Catatan terlalu panjang.';
  }
  return null;
};

const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b);

/**
 * True when the file's first bytes match its declared type, so a script
 * cannot be stored as a picture.
 */
export const proofMatchesType = (bytes: Uint8Array, contentType: string): boolean => {
  switch (contentType) {
    case 'image/jpeg':
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]);
    case 'image/webp':
      return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8);
    case 'image/heic':
    case 'image/heif':
      return startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4); // "ftyp"
    case 'application/pdf':
      return startsWith(bytes, [0x25, 0x50, 0x44, 0x46]); // "%PDF"
    default:
      return false;
  }
};

/** The note a payment gets when it comes from a customer's claim. */
export const claimPaymentNote = (claim: Pick<ClaimInput, 'payerName' | 'note'>): string =>
  ['Konfirmasi pelanggan', claim.payerName?.trim() ? `a.n. ${claim.payerName.trim()}` : '', claim.note?.trim() ?? '']
    .filter(Boolean)
    .join(' · ')
    .slice(0, 500);
