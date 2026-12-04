/**
 * Invoice status lifecycle (F2-08). Shared by the app and Cloud Functions.
 *
 * Stored as language-neutral codes; the app translates them for display.
 * `overdue` is never stored: it is derived from the due date (see displayStatus).
 *
 * Self-contained on purpose: functions/ compiles this file on its own.
 */

export const INVOICE_STATUSES = ['draft', 'sent', 'partially_paid', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** What an invoice shows: its stored status, or `overdue` once past due and unpaid. */
export type DisplayStatus = InvoiceStatus | 'overdue';

/**
 * Status names of earlier app versions. The first version already stored
 * draft/sent/paid, which are current codes.
 */
const LEGACY_STATUSES: Record<string, InvoiceStatus> = {
  Dp: 'partially_paid',
  'Belum Terbayar': 'sent',
  Lunas: 'paid',
};

export const isInvoiceStatus = (value: unknown): value is InvoiceStatus =>
  typeof value === 'string' && (INVOICE_STATUSES as readonly string[]).includes(value);

/** The current code for a stored status; anything unknown counts as sent (billed, unpaid). */
export const normalizeStatus = (value: unknown): InvoiceStatus => {
  if (isInvoiceStatus(value)) return value;
  if (typeof value === 'string') {
    if (value in LEGACY_STATUSES) return LEGACY_STATUSES[value];
    const lower = value.trim().toLowerCase();
    if (isInvoiceStatus(lower)) return lower;
  }
  return 'sent';
};

/** Statuses that still expect a payment, so can become overdue. */
export const isOpenStatus = (status: InvoiceStatus): boolean => status === 'sent' || status === 'partially_paid';

/**
 * Today as YYYY-MM-DD, the format invoices store their dates in. Without a time
 * zone it is the local date of the device (the browser); the server passes one.
 */
export const todayIn = (timeZone?: string, now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/**
 * The status to show: `overdue` for a sent or partially paid invoice whose due
 * date has passed (an invoice due today is not overdue yet), else the stored one.
 */
export const displayStatus = (invoice: { status?: unknown; dueDate?: unknown }, today: string): DisplayStatus => {
  const status = normalizeStatus(invoice.status);
  const due = typeof invoice.dueDate === 'string' ? invoice.dueDate : '';
  return isOpenStatus(status) && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today ? 'overdue' : status;
};
