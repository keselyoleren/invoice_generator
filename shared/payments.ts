/**
 * Payments recorded against an invoice (F5-05). Shared by the app and Cloud
 * Functions.
 *
 * Each payment is a document in
 * `organizations/{orgId}/invoices/{invoiceId}/payments/{paymentId}`. The server
 * adds them up into the invoice's `amountPaid`; `balanceDue` and the status
 * (partially paid, paid) follow from it.
 *
 * Down payments of earlier versions were fields on the invoice
 * (`downPaymentAmount` on a partially paid invoice). They are turned into a
 * payment record when the workspace is migrated, or by the server as soon as a
 * payment is recorded for that invoice, so they are never counted twice.
 *
 * Self-contained on purpose: functions/ compiles shared/ on its own.
 */
import { normalizeStatus, type InvoiceStatus } from './invoiceStatus';

export const PAYMENT_METHODS = ['transfer', 'qris', 'cash', 'ewallet', 'card', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * How a payment came to be recorded: by hand, from a down payment (form or
 * migration), when an invoice was marked paid, or when a settlement invoice
 * was made for a DP invoice.
 */
export const PAYMENT_SOURCES = ['manual', 'down_payment', 'mark_paid', 'settlement'] as const;
export type PaymentSource = (typeof PAYMENT_SOURCES)[number];

/** Largest amount of one payment; far above any real invoice, below float trouble. */
export const MAX_PAYMENT_AMOUNT = 1e12;
/** Largest proof of payment file (image or PDF). */
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export interface PaymentRecord {
  amount: number;
  /** YYYY-MM-DD, the day the money was received. */
  date: string;
  method: PaymentMethod;
  note?: string;
  /** Storage path of the proof of payment, if any. */
  proofPath?: string;
  source?: PaymentSource;
  createdAt: string;
  createdBy: string;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Sum of payment amounts, ignoring anything that is not a positive number. */
export const sumPayments = (payments: { amount?: unknown }[]): number =>
  payments.reduce((sum, p) => sum + Math.max(num(p.amount), 0), 0);

/**
 * A down payment still stored on the invoice the way earlier versions did:
 * only on a partially paid invoice, clamped to its total like the totals do.
 */
export const legacyDownPayment = (data: { status?: unknown; downPaymentAmount?: unknown; total?: unknown }): number =>
  normalizeStatus(data.status) === 'partially_paid' ? Math.max(num(data.downPaymentAmount), 0) : 0;

/** Everything received for an invoice: recorded payments plus a down payment not yet turned into one. */
export const paidSoFar = (data: { status?: unknown; downPaymentAmount?: unknown; amountPaid?: unknown }): number =>
  Math.max(num(data.amountPaid), 0) + legacyDownPayment(data);

/**
 * The status that matches what was paid. A void invoice stays void. Payments
 * move an invoice up to partially paid or paid; with `demote`, used when
 * payments were removed, a partially paid or paid invoice with nothing paid
 * any more goes back to sent. Without payments the status is left as set (an
 * invoice marked paid before payments were recorded stays paid).
 */
export const statusForPayments = (
  status: InvoiceStatus,
  total: number,
  paid: number,
  options: { demote?: boolean } = {}
): InvoiceStatus => {
  if (status === 'void') return status;
  if (paid > 0) return paid >= total ? 'paid' : 'partially_paid';
  if (options.demote && (status === 'partially_paid' || status === 'paid')) return 'sent';
  return status;
};

/** YYYY-MM-DD for a payment date. */
export const isPaymentDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
