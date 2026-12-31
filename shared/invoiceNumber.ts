/**
 * Invoice number formats, shared by the app and Cloud Functions (orders from
 * the sheet are numbered on the server).
 *
 * Self-contained on purpose: functions/ compiles this file on its own.
 */

export interface InvoiceNumbering {
  /** e.g. INV/{YYYY}/{MM}/{SEQ:4} */
  format: string;
  /** When the sequence starts again at 1. */
  reset: 'yearly' | 'monthly' | 'never';
}

/**
 * Invoice number formats use tokens: {YYYY} {YY} {MM} {DD} and {SEQ} / {SEQ:n}
 * (sequence padded to n digits). The sequence restarts every year, every month
 * or never, per workspace.
 */
export const DEFAULT_NUMBERING: InvoiceNumbering = { format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' };

const SEQ_RE = /\{SEQ(?::(\d+))?\}/g;
const MAX_LENGTH = 40;

const parts = (date: string) => {
  const [y = '', m = '', d = ''] = (date || '').split('-');
  return { y, m, d };
};

/** Key of the counter period an invoice dated `date` belongs to. */
export const numberingPeriod = (reset: InvoiceNumbering['reset'], date: string): string => {
  const { y, m } = parts(date);
  if (reset === 'yearly') return y;
  if (reset === 'monthly') return `${y}-${m}`;
  return 'all';
};

export const formatInvoiceNumber = (format: string, date: string, seq: number): string => {
  const { y, m, d } = parts(date);
  return format
    .replace(/\{YYYY\}/g, y)
    .replace(/\{YY\}/g, y.slice(-2))
    .replace(/\{MM\}/g, m)
    .replace(/\{DD\}/g, d)
    .replace(SEQ_RE, (_, width) => String(seq).padStart(width ? Number(width) : 1, '0'));
};

/** Returns an error message, or null when the numbering can be used. */
export const validateNumbering = (n: InvoiceNumbering): string | null => {
  const format = n.format.trim();
  if (!format) return 'Format nomor wajib diisi.';
  const seqs = [...format.matchAll(SEQ_RE)];
  if (seqs.length !== 1) return 'Format harus berisi tepat satu {SEQ} atau {SEQ:4}.';
  const width = seqs[0][1] ? Number(seqs[0][1]) : 1;
  if (width < 1 || width > 8) return 'Panjang {SEQ:n} harus 1–8 digit.';
  const rest = format.replace(SEQ_RE, '').replace(/\{(YYYY|YY|MM|DD)\}/g, '');
  if (/[{}]/.test(rest)) return 'Token tidak dikenal. Gunakan {YYYY}, {YY}, {MM}, {DD}, {SEQ:4}.';
  if (/[#?\\]/.test(rest)) return 'Format tidak boleh berisi karakter #, ? atau \\.';
  if (n.reset === 'monthly' && !/\{MM\}/.test(format)) return 'Reset bulanan butuh token {MM} agar nomor tidak bentrok.';
  if (n.reset !== 'never' && !/\{(YYYY|YY)\}/.test(format)) return 'Reset tahunan/bulanan butuh token {YYYY} atau {YY}.';
  if (formatInvoiceNumber(format, '2026-12-31', 10 ** width - 1).length > MAX_LENGTH) return `Nomor maksimal ${MAX_LENGTH} karakter.`;
  return null;
};

export const normalizeNumbering = (n: Partial<InvoiceNumbering> | undefined): InvoiceNumbering => ({
  format: (n?.format ?? DEFAULT_NUMBERING.format).trim(),
  reset: n?.reset === 'yearly' || n?.reset === 'never' || n?.reset === 'monthly' ? n.reset : DEFAULT_NUMBERING.reset,
});

/** Comparison key for uniqueness: case and surrounding spaces do not count. */
export const invoiceNumberKey = (number: string) => number.trim().toLowerCase();
