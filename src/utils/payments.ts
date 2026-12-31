import { calculateTotals } from '../../shared/invoiceTotals';
import { normalizeStatus } from '../../shared/invoiceStatus';
import { legacyDownPayment, paidSoFar, type PaymentMethod, type PaymentSource } from '../../shared/payments';
import type { Invoice, InvoiceFormData } from '../types/invoice';

/** What is entered to record a payment. */
export interface PaymentInput {
  amount: number;
  date: string;
  method: PaymentMethod;
  note?: string;
  source?: PaymentSource;
}

/** The document of a new payment, as the rules expect it. */
export const paymentData = (input: PaymentInput, uid: string, now: string, proofPath?: string) => ({
  amount: input.amount,
  date: input.date,
  method: input.method,
  ...(input.note?.trim() ? { note: input.note.trim().slice(0, 500) } : {}),
  ...(proofPath ? { proofPath } : {}),
  source: input.source ?? 'manual',
  createdAt: now,
  createdBy: uid,
});

const METHOD_LABELS: Record<PaymentMethod, { id: string; en: string }> = {
  transfer: { id: 'Transfer bank', en: 'Bank transfer' },
  qris: { id: 'QRIS', en: 'QRIS' },
  cash: { id: 'Tunai', en: 'Cash' },
  ewallet: { id: 'E-wallet', en: 'E-wallet' },
  card: { id: 'Kartu', en: 'Card' },
  other: { id: 'Lainnya', en: 'Other' },
};

export const paymentMethodLabel = (method: PaymentMethod, lang: string = 'id') =>
  (METHOD_LABELS[method] ?? METHOD_LABELS.other)[lang === 'en' ? 'en' : 'id'];

/** Received so far: recorded payments plus a down payment of an earlier version. */
export const invoicePaid = (invoice: Pick<Invoice, 'status' | 'downPaymentAmount' | 'amountPaid'>) => paidSoFar(invoice);

/** What is still to be paid on an invoice. */
export const invoiceBalance = (invoice: Invoice) =>
  Math.max((invoice.total ?? 0) - invoicePaid(invoice), 0);

/** Payments to record when an invoice is saved from the form (F5-05). */
export interface PaymentsOnSave {
  /** On the invoice itself. */
  own: PaymentInput[];
  /** On the DP invoice a settlement invoice settles: what it still had to receive. */
  parent: { invoiceId: string; input: PaymentInput } | null;
}

/**
 * The form still offers the familiar DP and paid statuses; what they mean is
 * recorded as payments, dated the invoice date, and the invoice itself keeps
 * no down payment fields (see `toWrite` in src/services/invoices.ts):
 *
 * - a down payment stored on the invoice by an earlier version becomes a
 *   payment record as it is;
 * - DP / partially paid: the down payment, less what was already received;
 * - paid: the rest of the total;
 * - a settlement (pelunasan) invoice saved as paid: nothing on itself (it
 *   repeats the DP invoice's items), but the balance of its DP invoice is
 *   recorded there, so that invoice becomes paid too.
 *
 * Nothing is ever taken back here: payments are removed one by one on the
 * invoice page.
 */
export const paymentsOnSave = (
  data: InvoiceFormData,
  previous: Invoice | undefined,
  parent: Invoice | undefined
): PaymentsOnSave => {
  const status = normalizeStatus(data.status);
  const base = { date: data.date, method: 'other' as const };
  const own: PaymentInput[] = [];

  const legacy = previous ? legacyDownPayment(previous) : 0;
  if (legacy > 0) own.push({ ...base, date: previous?.date || data.date, amount: legacy, source: 'down_payment' });
  const already = Math.max(previous?.amountPaid ?? 0, 0) + legacy;

  if (data.invoiceType === 'pelunasan') {
    const newlyPaid = status === 'paid' && (!previous || normalizeStatus(previous.status) !== 'paid');
    return { own, parent: newlyPaid && parent ? settlementPayment(parent, data.date, data.invoiceNumber) : null };
  }

  const totals = calculateTotals({ ...data, amountPaid: 0 });
  const target = status === 'partially_paid' ? totals.downPaymentAmount : status === 'paid' ? totals.total : 0;
  if (target > already) {
    own.push({ ...base, amount: target - already, source: status === 'paid' ? 'mark_paid' : 'down_payment' });
  }
  return { own, parent: null };
};

/** The payment that settles what a DP invoice still had to receive, or null when nothing is left. */
export const settlementPayment = (
  parent: Invoice,
  date: string,
  settlementNumber: string
): { invoiceId: string; input: PaymentInput } | null => {
  const balance = invoiceBalance(parent);
  const parentStatus = normalizeStatus(parent.status);
  if (balance <= 0 || parentStatus === 'void' || parentStatus === 'paid') return null;
  const note = settlementNumber ? `Pelunasan #${settlementNumber}` : 'Pelunasan';
  return { invoiceId: parent.id, input: { amount: balance, date, method: 'other', source: 'settlement', note } };
};

/** The payment that marks an invoice paid: what it still had to receive, dated today. */
export const markPaidPayment = (invoice: Invoice, today: string): PaymentInput | null => {
  const balance = invoiceBalance(invoice);
  return balance > 0 ? { amount: balance, date: today, method: 'other', source: 'mark_paid', note: 'Ditandai lunas' } : null;
};
