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
  deleteField,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { paths } from './workspace';
import { addPayment, recountPayments } from './invoices';
import { normalizeStatus } from '../../shared/invoiceStatus';
import { MAX_PROOF_BYTES } from '../../shared/payments';
import type { PaymentInput } from '../utils/payments';
import type { InvoicePayment } from '../types/invoice';
import type { Organization } from '../types/organization';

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
 * Records a payment, with the invoice's new balance and status. A proof file is uploaded first, next to where the payment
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
  await addPayment(db, orgId, uid, invoiceId, paymentRef.id, input, proofPath);
  return paymentRef.id;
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

/**
 * Repairs workspaces where a development version moved the down payments of
 * all invoices into payment records (`paymentsMigratedAt`) and left counting
 * them to Cloud Functions that were not deployed: counts the payments of every
 * invoice without an `amountPaid`, then clears the mark. Down payments of other
 * workspaces stay on their invoices until one is saved or paid.
 *
 * Must run as an owner/admin. Returns how many invoices changed, or null when
 * there is nothing to repair.
 */
export const repairMovedDownPayments = async (db: Firestore, orgId: string): Promise<number | null> => {
  const orgRef = doc(db, paths.organization(orgId));
  const org = (await getDoc(orgRef)).data() as Organization | undefined;
  if (!org?.paymentsMigratedAt) return null;

  let changed = 0;
  for (const d of (await getDocs(collection(db, paths.invoices(orgId)))).docs) {
    if (d.data().amountPaid !== undefined || normalizeStatus(d.data().status) === 'draft') continue;
    if (await recountPayments(db, orgId, d.id)) changed++;
  }
  await updateDoc(orgRef, { paymentsMigratedAt: deleteField() });
  return changed;
};
