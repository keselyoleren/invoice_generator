import { collection, doc, DocumentReference, Firestore, getDoc, getDocs, limit, query, runTransaction, where } from 'firebase/firestore';
import { paths } from './workspace';
import { formatInvoiceNumber, invoiceNumberKey, normalizeNumbering, numberingPeriod } from '../../shared/invoiceNumber';
import type { InvoiceNumbering } from '../types/organization';

/**
 * Sequential invoice numbers. Each counter period has its own document
 * (`organizations/{orgId}/counters/invoice-{period}`), so back-dated invoices
 * continue the right month's sequence. The counter is only advanced when an
 * invoice is saved, inside a transaction, so two people saving at the same
 * time never get the same number.
 */
export const counterPath = (orgId: string, period: string) => `organizations/${orgId}/counters/invoice-${period}`;

export class InvoiceNumberTakenError extends Error {
  constructor(public readonly invoiceNumber: string) {
    super(`Nomor invoice ${invoiceNumber} sudah dipakai.`);
    this.name = 'InvoiceNumberTakenError';
  }
}

/** True when another invoice of the workspace already uses `number` (case-insensitive). */
export const isInvoiceNumberTaken = async (db: Firestore, orgId: string, number: string, excludeId?: string) => {
  const key = invoiceNumberKey(number);
  const col = collection(db, paths.invoices(orgId));
  const [byKey, byExact] = await Promise.all([
    getDocs(query(col, where('invoiceNumberKey', '==', key), limit(2))),
    // Invoices saved before numberKey existed only have the number itself.
    getDocs(query(col, where('invoiceNumber', '==', number.trim()), limit(2))),
  ]);
  return [...byKey.docs, ...byExact.docs].some(d => d.id !== excludeId);
};

/** The number the next invoice dated `date` would most likely get (for display only). */
export const peekNextInvoiceNumber = async (db: Firestore, orgId: string, numbering: InvoiceNumbering | undefined, date: string) => {
  const n = normalizeNumbering(numbering);
  const snap = await getDoc(doc(db, counterPath(orgId, numberingPeriod(n.reset, date))));
  const seq = ((snap.data()?.seq as number | undefined) ?? 0) + 1;
  return formatInvoiceNumber(n.format, date, seq);
};

const MAX_ATTEMPTS = 20;
const MAX_CONFLICT_RETRIES = 8;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Advances a counter by one. When two saves race, the rules reject the one that
 * read a stale value (it would reuse a number) as permission-denied rather than
 * as a retryable conflict, so those are retried here with a short random delay.
 */
const nextSeq = async (db: Firestore, ref: DocumentReference): Promise<number> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        const next = ((snap.data()?.seq as number | undefined) ?? 0) + 1;
        tx.set(ref, { seq: next, updatedAt: new Date().toISOString() });
        return next;
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      const conflict = code === 'permission-denied' || code === 'aborted' || code === 'failed-precondition';
      if (!conflict || attempt >= MAX_CONFLICT_RETRIES) throw error;
      await wait(30 + Math.random() * 120 * (attempt + 1));
    }
  }
};

/**
 * Reserves the next free number for an invoice dated `date`. Numbers that are
 * already in use (e.g. typed by hand earlier) are skipped.
 */
export const allocateInvoiceNumber = async (
  db: Firestore,
  orgId: string,
  numbering: InvoiceNumbering | undefined,
  date: string
): Promise<string> => {
  const n = normalizeNumbering(numbering);
  const ref = doc(db, counterPath(orgId, numberingPeriod(n.reset, date)));

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const seq = await nextSeq(db, ref);
    const number = formatInvoiceNumber(n.format, date, seq);
    if (!(await isInvoiceNumberTaken(db, orgId, number))) return number;
  }
  throw new Error('Tidak bisa membuat nomor invoice baru. Periksa format penomoran di Pengaturan.');
};
