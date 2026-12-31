import {
  collection,
  doc,
  Firestore,
  getDocsFromServer,
  runTransaction,
  type DocumentData,
  type DocumentReference,
  type Transaction,
} from 'firebase/firestore';
import { paths } from './workspace';
import { markPaidPayment, paymentData, paymentsOnSave, settlementPayment, type PaymentInput } from '../utils/payments';
import { calculateTotals, SERVER_TOTAL_FIELDS, totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus, type InvoiceStatus } from '../../shared/invoiceStatus';
import { isPaymentDate, legacyDownPayment, statusForPayments, sumPayments } from '../../shared/payments';
import type { Invoice, InvoiceFormData } from '../types/invoice';

// Saving invoices together with their payments (F5-05).
//
// The app itself keeps `amountPaid` and the status in step with the payment
// records, in the same transaction, so balances are right without Cloud
// Functions. Every payment written here also writes its invoice; a transaction
// that read the invoice before someone else's payment is therefore retried, and
// counts that payment too. When the functions are deployed, onPaymentWritten
// adds up the same records and finds nothing to change.

/** An invoice keeps no down payment fields; a down payment is a payment record. */
const NO_DOWN_PAYMENT = { downPaymentMode: 'percentage', downPaymentPercentage: 0, downPaymentAmount: 0 } as const;

/**
 * What the app writes of the form: without totals (firestore.rules refuse them
 * from the app; they are computed when reading), and without the down payment,
 * which is recorded as a payment instead (see paymentsOnSave).
 */
const toWrite = (data: InvoiceFormData) => {
  const out: Record<string, unknown> = { ...data };
  for (const key of SERVER_TOTAL_FIELDS) delete out[key];
  delete out.amountPaid;
  // Firestore refuses undefined values (e.g. no customerId picked).
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return { ...out, ...NO_DOWN_PAYMENT };
};

/**
 * An invoice as read. Stored totals can be missing (new invoice, or no Cloud
 * Functions) or stale (edited items); they are computed here with the same code
 * the server uses, so the list and previews never show blanks or old amounts.
 * Status names of earlier versions read as their current code.
 */
export const withTotals = (id: string, data: Record<string, unknown>): Invoice => {
  const patch = totalsPatch(data);
  return { id, ...data, ...patch, status: normalizeStatus(data.status) } as Invoice;
};

/** An invoice read in a transaction, with `amountPaid` counted from its payment records. */
interface CountedInvoice {
  ref: DocumentReference;
  invoice: Invoice;
  payments: { id: string; amount?: unknown }[];
}

const readCounted = async (tx: Transaction, db: Firestore, orgId: string, invoiceId: string): Promise<CountedInvoice | null> => {
  const ref = doc(db, paths.invoice(orgId, invoiceId));
  // The invoice first: a payment recorded after this read changes it, and the transaction runs again.
  const snap = await tx.get(ref);
  if (!snap.exists()) return null;
  const docs = (await getDocsFromServer(collection(db, paths.payments(orgId, invoiceId)))).docs;
  const payments = docs.map(d => ({ id: d.id, amount: d.data().amount as unknown }));
  return { ref, invoice: withTotals(invoiceId, { ...snap.data(), amountPaid: sumPayments(payments) }), payments };
};

const addPayments = (
  tx: Transaction,
  db: Firestore,
  orgId: string,
  invoiceId: string,
  uid: string,
  now: string,
  inputs: PaymentInput[]
) => {
  for (const input of inputs) tx.set(doc(collection(db, paths.payments(orgId, invoiceId))), paymentData(input, uid, now));
};

/** The down payment an earlier version stored on the invoice, as the payment it becomes. */
const storedDownPayment = (invoice: Invoice, now: string): PaymentInput[] => {
  const amount = legacyDownPayment(invoice);
  if (amount <= 0) return [];
  return [{ amount, date: isPaymentDate(invoice.date) ? invoice.date : now.slice(0, 10), method: 'other', source: 'down_payment' }];
};

/** The status of an invoice (fields as stored) once `amountPaid` was received. */
const paidStatus = (fields: Record<string, unknown>, amountPaid: number, demote = false): InvoiceStatus => {
  const status = normalizeStatus(fields.status);
  return statusForPayments(status, calculateTotals({ ...fields, status }).total, amountPaid, { demote });
};

/**
 * Adds payments to a counted invoice and brings its paid amount and status up
 * to date. A down payment still stored on it is turned into a payment first.
 */
const settle = (
  tx: Transaction,
  db: Firestore,
  orgId: string,
  uid: string,
  now: string,
  { ref, invoice }: CountedInvoice,
  inputs: PaymentInput[],
  status?: InvoiceStatus
) => {
  const all = [...storedDownPayment(invoice, now), ...inputs];
  addPayments(tx, db, orgId, invoice.id, uid, now, all);
  const amountPaid = (invoice.amountPaid ?? 0) + sumPayments(all);
  tx.update(ref, { amountPaid, status: status ?? paidStatus({ ...invoice }, amountPaid), ...NO_DOWN_PAYMENT, updatedAt: now });
};

/** The number of an invoice being saved; checked or allocated beforehand. */
interface SavedNumber {
  invoiceNumber: string;
  invoiceNumberKey: string;
}

/**
 * Creates (no `id`) or updates an invoice from the form, with the payments the
 * save stands for: a down payment, the rest of a paid invoice, or the balance
 * of the DP invoice that a settlement invoice settles.
 */
export const saveInvoice = async (
  db: Firestore,
  orgId: string,
  uid: string,
  data: InvoiceFormData,
  number: SavedNumber,
  id?: string
): Promise<Invoice> => {
  const invoiceId = id ?? doc(collection(db, paths.invoices(orgId))).id;
  const now = new Date().toISOString();

  return runTransaction(db, async tx => {
    const current = id ? await readCounted(tx, db, orgId, id) : null;
    if (id && !current) throw new Error('Invoice not found');
    const maySettle = data.invoiceType === 'pelunasan' && !!data.parentInvoiceId && normalizeStatus(data.status) === 'paid';
    const parent = maySettle && data.parentInvoiceId ? await readCounted(tx, db, orgId, data.parentInvoiceId) : null;

    const { own, parent: settles } = paymentsOnSave({ ...data, ...number }, current?.invoice, parent?.invoice);
    const amountPaid = (current?.invoice.amountPaid ?? 0) + sumPayments(own);
    const fields: DocumentData = { ...toWrite(data), ...number, updatedAt: now };
    fields.status = paidStatus(fields, amountPaid);
    if (amountPaid > 0 || current) fields.amountPaid = amountPaid;

    const ref = doc(db, paths.invoice(orgId, invoiceId));
    if (current) tx.update(ref, fields);
    else tx.set(ref, { ...fields, createdBy: uid, createdAt: now });
    addPayments(tx, db, orgId, invoiceId, uid, now, own);
    if (parent && settles) settle(tx, db, orgId, uid, now, parent, [settles.input]);

    return withTotals(invoiceId, { ...fields, createdAt: current?.invoice.createdAt ?? now });
  });
};

/**
 * Marks an invoice paid by recording what it still had to receive as a payment
 * (for a settlement invoice, on the DP invoice it settles).
 */
export const markPaid = async (db: Firestore, orgId: string, uid: string, invoiceId: string): Promise<void> => {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  await runTransaction(db, async tx => {
    const current = await readCounted(tx, db, orgId, invoiceId);
    if (!current) throw new Error('Invoice not found');
    const { invoice, ref } = current;

    if (invoice.invoiceType === 'pelunasan') {
      const parent = invoice.parentInvoiceId ? await readCounted(tx, db, orgId, invoice.parentInvoiceId) : null;
      const settles = parent ? settlementPayment(parent.invoice, today, invoice.invoiceNumber) : null;
      if (parent && settles) settle(tx, db, orgId, uid, now, parent, [settles.input]);
      tx.update(ref, { status: 'paid', updatedAt: now });
      return;
    }
    const rest = markPaidPayment(invoice, today);
    settle(tx, db, orgId, uid, now, current, rest ? [rest] : [], 'paid');
  });
};

/** Records one payment under a known ID (its proof was uploaded next to it), with the invoice's new balance. */
export const addPayment = async (
  db: Firestore,
  orgId: string,
  uid: string,
  invoiceId: string,
  paymentId: string,
  input: PaymentInput,
  proofPath?: string
): Promise<void> => {
  const now = new Date().toISOString();
  await runTransaction(db, async tx => {
    const current = await readCounted(tx, db, orgId, invoiceId);
    if (!current) throw new Error('Invoice not found');
    const { invoice, ref } = current;
    const stored = storedDownPayment(invoice, now);
    addPayments(tx, db, orgId, invoiceId, uid, now, stored);
    tx.set(doc(db, paths.payment(orgId, invoiceId, paymentId)), paymentData(input, uid, now, proofPath));
    const amountPaid = (invoice.amountPaid ?? 0) + sumPayments([...stored, input]);
    tx.update(ref, { amountPaid, status: paidStatus({ ...invoice }, amountPaid), ...NO_DOWN_PAYMENT, updatedAt: now });
  });
};

/** Removes a payment; the invoice goes back to partially paid, or to sent when nothing is left. */
export const removePayment = async (db: Firestore, orgId: string, uid: string, invoiceId: string, paymentId: string): Promise<void> => {
  const now = new Date().toISOString();
  await runTransaction(db, async tx => {
    const current = await readCounted(tx, db, orgId, invoiceId);
    if (!current) throw new Error('Invoice not found');
    const { invoice, ref, payments } = current;
    if (!payments.some(p => p.id === paymentId)) return; // already removed by someone else
    const stored = storedDownPayment(invoice, now);
    addPayments(tx, db, orgId, invoiceId, uid, now, stored);
    tx.delete(doc(db, paths.payment(orgId, invoiceId, paymentId)));
    const amountPaid = sumPayments([...payments.filter(p => p.id !== paymentId), ...stored]);
    tx.update(ref, { amountPaid, status: paidStatus({ ...invoice }, amountPaid, true), ...NO_DOWN_PAYMENT, updatedAt: now });
  });
};

/** Counts the payments of an invoice that has records but no `amountPaid`. Returns whether it changed. */
export const recountPayments = (db: Firestore, orgId: string, invoiceId: string): Promise<boolean> =>
  runTransaction(db, async tx => {
    const current = await readCounted(tx, db, orgId, invoiceId);
    const amountPaid = current?.invoice.amountPaid ?? 0;
    if (!current || amountPaid <= 0) return false;
    tx.update(current.ref, { amountPaid, status: paidStatus({ ...current.invoice }, amountPaid) });
    return true;
  });
