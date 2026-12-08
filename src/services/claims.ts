import { collection, Firestore, onSnapshot, query, where } from 'firebase/firestore';
import { Functions, httpsCallable } from 'firebase/functions';
import { paths } from './workspace';
import { CLAIM_PROOF_TYPES, type ClaimInput } from '../../shared/paymentClaims';
import { MAX_PROOF_BYTES } from '../../shared/payments';
import { resizeImageToDataUrl } from '../utils/image';
import type { PaymentClaim } from '../types/invoice';

/** Photos are scaled down before sending: a phone photo of a receipt is several MB. */
const PROOF_MAX_SIZE = 1600;
const PROOF_MAX_BYTES = 1.5 * 1024 * 1024;

const fileBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('File tidak bisa dibaca.'));
    reader.readAsDataURL(file);
  });

/** Why a file cannot be sent as a proof of transfer, or null when it can. */
export const claimProofProblem = (file: File, english = false): string | null => {
  if (!(CLAIM_PROOF_TYPES as readonly string[]).includes(file.type)) {
    return english ? 'The proof must be a photo (JPG, PNG) or a PDF.' : 'Bukti harus berupa foto (JPG, PNG) atau PDF.';
  }
  if (file.size > MAX_PROOF_BYTES * 2) return english ? 'The file is larger than 10 MB.' : 'Ukuran file lebih dari 10 MB.';
  return null;
};

/**
 * The proof as the server takes it. JPEG, PNG and WebP photos are scaled down
 * (falling back to the file as it is); HEIC and PDF are sent as they are.
 */
export const prepareClaimProof = async (file: File): Promise<{ contentType: string; contentBase64: string }> => {
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
    try {
      const dataUrl = await resizeImageToDataUrl(file, PROOF_MAX_SIZE, PROOF_MAX_BYTES);
      const [head, data = ''] = dataUrl.split(',');
      return { contentType: head.slice(5, head.indexOf(';')), contentBase64: data };
    } catch {
      // Sent as it is below; the server checks the size.
    }
  }
  if (file.size > MAX_PROOF_BYTES) throw new Error('Ukuran bukti maksimal 5 MB.');
  return { contentType: file.type, contentBase64: await fileBase64(file) };
};

/** "Saya sudah bayar": sends the customer's claim, with an optional proof, from the public page. */
export const submitPaymentClaim = async (functions: Functions, token: string, input: ClaimInput, proof?: File | null) => {
  const call = httpsCallable<unknown, { claimId: string }>(functions, 'submitPaymentClaim');
  const result = await call({ token, ...input, proof: proof ? await prepareClaimProof(proof) : null });
  return result.data;
};

/** Accepts a claim (it becomes a payment with its proof) or rejects it. */
export const resolvePaymentClaim = async (functions: Functions, orgId: string, invoiceId: string, claimId: string, accept: boolean) => {
  const call = httpsCallable<unknown, { status: 'accepted' | 'rejected'; paymentId?: string }>(functions, 'resolvePaymentClaim');
  return (await call({ orgId, invoiceId, claimId, accept })).data;
};

/** Claims of an invoice still waiting to be checked, the oldest first. */
export const subscribePendingClaims = (
  db: Firestore,
  orgId: string,
  invoiceId: string,
  onChange: (claims: PaymentClaim[]) => void,
  onError: (error: Error) => void
) =>
  onSnapshot(
    query(collection(db, paths.claims(orgId, invoiceId)), where('status', '==', 'pending')),
    snap =>
      onChange(
        snap.docs
          .map(d => ({ id: d.id, ...d.data() }) as PaymentClaim)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      ),
    onError
  );

/** All claims of an invoice, whatever their status, for its activity timeline. */
export const subscribeClaims = (
  db: Firestore,
  orgId: string,
  invoiceId: string,
  onChange: (claims: PaymentClaim[]) => void,
  onError: (error: Error) => void
) => onSnapshot(collection(db, paths.claims(orgId, invoiceId)), snap => onChange(snap.docs.map(d => ({ id: d.id, ...d.data() }) as PaymentClaim)), onError);
