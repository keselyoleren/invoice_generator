import {
  collection,
  doc,
  Firestore,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { paths } from './workspace';
import { legacyDownPayment, MAX_PROOF_BYTES, type PaymentMethod, type PaymentSource } from '../../shared/payments';
import type { InvoicePayment } from '../types/invoice';
import type { Organization } from '../types/organization';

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

/** Adds a new payment of an invoice to a batch (e.g. with the invoice it belongs to); returns its id. */
export const addPaymentToBatch = (
  db: Firestore,
  batch: WriteBatch,
  orgId: string,
  invoiceId: string,
  input: PaymentInput,
  uid: string,
  now: string = new Date().toISOString()
): string => {
  const paymentRef = doc(collection(db, paths.payments(orgId, invoiceId)));
  batch.set(paymentRef, paymentData(input, uid, now));
  return paymentRef.id;
};

const PROOF_TYPES = /^(image\/.+|application\/pdf)$/;

/** Why a file cannot be a proof of payment, or null when it can. */
export const proofProblem = (file: File): string | null => {
  if (!PROOF_TYPES.test(file.type)) return 'Bukti harus berupa gambar atau PDF.';
  if (file.size > MAX_PROOF_BYTES) return 'Ukuran bukti maksimal 5 MB.';
  return null;
};

/** File name safe for a Storage path. */
const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-120) || 'bukti';

/**
 * Records a payment. A proof file is uploaded first, next to where the payment
 * will be, so the payment is only saved with a proof that is really there.
 */
export const recordPayment = async (
  db: Firestore,
  storage: FirebaseStorage,
  orgId: string,
  invoiceId: string,
  uid: string,
  input: PaymentInput,
  proof?: File | null
): Promise<string> => {
  const paymentRef = doc(collection(db, paths.payments(orgId, invoiceId)));
  let proofPath: string | undefined;
  if (proof) {
    const problem = proofProblem(proof);
    if (problem) throw new Error(problem);
    proofPath = `${paths.payment(orgId, invoiceId, paymentRef.id)}/${safeName(proof.name)}`;
    await uploadBytes(ref(storage, proofPath), proof, { contentType: proof.type });
  }
  const batch = writeBatch(db);
  batch.set(paymentRef, paymentData(input, uid, new Date().toISOString(), proofPath));
  await batch.commit();
  return paymentRef.id;
};

/** Removes a payment; the server recounts the invoice and removes the proof file. */
export const deletePayment = async (db: Firestore, orgId: string, invoiceId: string, paymentId: string) => {
  const batch = writeBatch(db);
  batch.delete(doc(db, paths.payment(orgId, invoiceId, paymentId)));
  await batch.commit();
};

/** Payments of an invoice, the latest first. */
export const subscribePayments = (
  db: Firestore,
  orgId: string,
  invoiceId: string,
  onChange: (payments: InvoicePayment[]) => void,
  onError: (error: Error) => void
) =>
  onSnapshot(
    query(collection(db, paths.payments(orgId, invoiceId)), orderBy('date', 'desc')),
    snap => onChange(snap.docs.map(d => ({ id: d.id, ...d.data() }) as InvoicePayment)),
    onError
  );

/** A link to open a proof of payment (members only). */
export const proofUrl = (storage: FirebaseStorage, proofPath: string) => getDownloadURL(ref(storage, proofPath));

const BATCH_LIMIT = 200;

/**
 * One-time move of down payments stored on invoices by earlier versions into
 * payment records (F5-05), for every invoice of the workspace. Each invoice
 * gets its payment and loses its down payment fields in the same batch; the
 * server then counts the payment into amountPaid, so the balance stays the
 * same. Invoices that get a payment before this runs are converted by the
 * server itself.
 *
 * Must run as an owner/admin. Returns how many invoices changed, or null when
 * the workspace was already done.
 */
export const migrateDownPayments = async (
  db: Firestore,
  orgId: string,
  uid: string,
  now: string = new Date().toISOString()
): Promise<number | null> => {
  const orgRef = doc(db, paths.organization(orgId));
  const org = (await getDoc(orgRef)).data() as Organization | undefined;
  if (!org || org.paymentsMigratedAt) return null;

  const invoices = (await getDocs(collection(db, paths.invoices(orgId)))).docs.filter(d => legacyDownPayment(d.data()) > 0);
  for (let i = 0; i < invoices.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const d of invoices.slice(i, i + BATCH_LIMIT)) {
      const data = d.data();
      const date = typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : now.slice(0, 10);
      addPaymentToBatch(db, batch, orgId, d.id, { amount: legacyDownPayment(data), date, method: 'other', source: 'down_payment' }, uid, now);
      batch.update(d.ref, { downPaymentMode: 'percentage', downPaymentPercentage: 0, downPaymentAmount: 0 });
    }
    await batch.commit();
  }

  await updateDoc(orgRef, { paymentsMigratedAt: now });
  return invoices.length;
};
