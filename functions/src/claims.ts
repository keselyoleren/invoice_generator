import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { calculateTotals } from '../../shared/invoiceTotals';
import { isOpenStatus, normalizeStatus, todayIn } from '../../shared/invoiceStatus';
import { emailHtml, isEmail, senderAddress } from '../../shared/emailMessage';
import { isPublicToken } from '../../shared/publicInvoice';
import { MAX_PROOF_BYTES } from '../../shared/payments';
import {
  CLAIM_INTERVAL_MS,
  CLAIM_PROOF_TYPES,
  claimPaymentNote,
  claimProblem,
  MAX_CLAIMS_PER_INVOICE,
  MAX_PENDING_CLAIMS,
  proofMatchesType,
  type ClaimInput,
} from '../../shared/paymentClaims';
import { apiKey, appUrl, emailFrom, emulated, postEmail, RESEND_API_KEY } from './email';

/** Indonesian businesses: dates are checked against the day in Jakarta. */
const TIME_ZONE = 'Asia/Jakarta';

interface SubmitRequest extends Partial<ClaimInput> {
  token?: unknown;
  proof?: { contentType?: unknown; contentBase64?: unknown } | null;
}

const optionalText = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
};

/** The proof file sent with a claim, checked: size, type and that its bytes are what it says. */
const readProof = (proof: SubmitRequest['proof']): { bytes: Buffer; contentType: string } | null => {
  if (!proof) return null;
  const { contentType, contentBase64 } = proof;
  if (typeof contentType !== 'string' || !(CLAIM_PROOF_TYPES as readonly string[]).includes(contentType)) {
    throw new HttpsError('invalid-argument', 'Bukti harus berupa foto atau PDF.');
  }
  if (typeof contentBase64 !== 'string' || contentBase64.length > Math.ceil((MAX_PROOF_BYTES * 4) / 3) + 4 || !/^[A-Za-z0-9+/=]+$/.test(contentBase64)) {
    throw new HttpsError('invalid-argument', 'Ukuran bukti maksimal 5 MB.');
  }
  const bytes = Buffer.from(contentBase64, 'base64');
  if (!bytes.length || bytes.length > MAX_PROOF_BYTES || !proofMatchesType(bytes, contentType)) {
    throw new HttpsError('invalid-argument', 'File bukti tidak bisa dibaca.');
  }
  return { bytes, contentType };
};

/** Tells the business by email that a customer says they paid; never fails the claim. */
const notifyBusiness = async (orgId: string, invoiceId: string, invoice: FirebaseFirestore.DocumentData, claim: ClaimInput) => {
  const db = getFirestore();
  const org = (await db.doc(`organizations/${orgId}`).get()).data() ?? {};
  let to = org.email;
  if (!isEmail(to) && typeof org.ownerId === 'string') to = (await db.doc(`users/${org.ownerId}`).get()).get('email');
  if (!isEmail(to)) return;

  const amount = new Intl.NumberFormat(invoice.currency === 'usd' ? 'en-US' : 'id-ID', {
    style: 'currency',
    currency: invoice.currency === 'usd' ? 'USD' : 'IDR',
    maximumFractionDigits: invoice.currency === 'usd' ? 2 : 0,
  }).format(claim.amount);
  const customer = String(invoice.customer?.name || 'Pelanggan');
  const number = String(invoice.invoiceNumber ?? '');
  const text = [
    `${customer} mengonfirmasi sudah membayar ${amount} untuk invoice ${number} (tanggal bayar ${claim.date}).`,
    ...(claim.payerName ? [`Nama pengirim: ${claim.payerName}`] : []),
    ...(claim.note ? [`Catatan: ${claim.note}`] : []),
    '',
    'Cek mutasi rekening Anda, lalu konfirmasi atau tolak di halaman invoice.',
  ].join('\n');
  const base = appUrl().replace(/\/+$/, '');
  const link = /^https?:\/\//.test(base) ? `${base}/invoices/${invoiceId}` : undefined;
  const email = {
    from: senderAddress(emailFrom(), 'Tagihin'),
    to: [to],
    subject: `Konfirmasi pembayaran ${number} dari ${customer}`,
    text,
    html: emailHtml(text, { link, buttonLabel: 'Buka invoice', footer: 'Notifikasi dari Tagihin' }),
  };

  const key = apiKey();
  try {
    if (key) await postEmail(key, email);
    else if (emulated()) logger.info('Claim email not sent (emulator without RESEND_API_KEY)', { to, subject: email.subject });
  } catch (error) {
    logger.warn('Claim notification email failed', { orgId, error: String(error) });
  }
};

/**
 * "Saya sudah bayar" from the public link: anyone with the link may tell the
 * business they paid, with a proof file. Refused for an invoice that is not
 * open or has nothing left to pay, more than the balance, and past a few
 * claims waiting or one a minute (against spam).
 */
export const submitPaymentClaim = onCall({ cors: true, memory: '512MiB', secrets: [RESEND_API_KEY] }, async request => {
  const data = (request.data ?? {}) as SubmitRequest;
  if (!isPublicToken(data.token)) throw new HttpsError('invalid-argument', 'Link tidak valid.');
  const token = data.token;
  const db = getFirestore();
  const pub = await db.doc(`publicInvoices/${token}`).get();
  if (!pub.exists) throw new HttpsError('not-found', 'Link tidak ditemukan.');
  const { orgId, invoiceId } = pub.data() as { orgId: string; invoiceId: string };
  const invoiceRef = db.doc(`organizations/${orgId}/invoices/${invoiceId}`);

  const proof = readProof(data.proof);
  const input: ClaimInput = {
    amount: typeof data.amount === 'number' ? data.amount : NaN,
    date: typeof data.date === 'string' ? data.date : '',
    method: data.method as ClaimInput['method'],
    ...(optionalText(data.payerName, 120) ? { payerName: optionalText(data.payerName, 120) } : {}),
    ...(optionalText(data.note, 500) ? { note: optionalText(data.note, 500) } : {}),
  };

  const claimRef = invoiceRef.collection('claims').doc();
  const proofPath = proof ? `${claimRef.path}/bukti.${EXTENSIONS[proof.contentType]}` : undefined;
  const now = new Date();

  const invoice = await db.runTransaction(async tx => {
    const snap = await tx.get(invoiceRef);
    if (!snap.exists || snap.get('publicToken') !== token) throw new HttpsError('not-found', 'Link tidak ditemukan.');
    const inv = snap.data() ?? {};
    if (!isOpenStatus(normalizeStatus(inv.status))) {
      throw new HttpsError('failed-precondition', 'Invoice ini tidak sedang menunggu pembayaran.');
    }
    const { balanceDue } = calculateTotals(inv);
    const problem = claimProblem(input, balanceDue, todayIn(TIME_ZONE, now));
    if (problem) throw new HttpsError('invalid-argument', problem);

    const claims = (await tx.get(invoiceRef.collection('claims'))).docs.map(d => d.data());
    const pending = claims.filter(c => c.status === 'pending').length;
    const latest = Math.max(0, ...claims.map(c => Date.parse(String(c.createdAt)) || 0));
    if (claims.length >= MAX_CLAIMS_PER_INVOICE || pending >= MAX_PENDING_CLAIMS) {
      throw new HttpsError('resource-exhausted', 'Konfirmasi sebelumnya masih menunggu dicek. Hubungi penjual bila perlu.');
    }
    if (now.getTime() - latest < CLAIM_INTERVAL_MS) {
      throw new HttpsError('resource-exhausted', 'Konfirmasi baru saja terkirim. Coba lagi sebentar lagi.');
    }

    tx.create(claimRef, { ...input, status: 'pending', ...(proofPath ? { proofPath } : {}), createdAt: now.toISOString() });
    tx.update(invoiceRef, { pendingClaims: pending + 1 });
    return inv;
  });

  if (proof && proofPath) {
    try {
      await getStorage().bucket().file(proofPath).save(proof.bytes, { contentType: proof.contentType, resumable: false });
    } catch (error) {
      logger.error('Proof of a claim not stored', { path: proofPath, error: String(error) });
      // Without its proof the claim is taken back; deleting it recounts the invoice.
      await claimRef.delete();
      throw new HttpsError('internal', 'Bukti gagal diunggah. Coba lagi.');
    }
  }

  await notifyBusiness(orgId, invoiceId, invoice, input);
  return { claimId: claimRef.id };
});

interface ResolveRequest {
  orgId?: unknown;
  invoiceId?: unknown;
  claimId?: unknown;
  accept?: unknown;
}

const id = (value: unknown) => (typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null);

/**
 * A member who may edit invoices accepts a claim, which records it as a
 * payment with its proof (the invoice's paid amount and status follow in
 * onPaymentWritten), or rejects it. Done here rather than in the app so the
 * payment and the claim change together.
 */
export const resolvePaymentClaim = onCall(async request => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Masuk dulu.');
  const data = (request.data ?? {}) as ResolveRequest;
  const orgId = id(data.orgId);
  const invoiceId = id(data.invoiceId);
  const claimId = id(data.claimId);
  if (!orgId || !invoiceId || !claimId || typeof data.accept !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Permintaan tidak valid.');
  }
  const accept = data.accept;
  const db = getFirestore();
  const member = await db.doc(`organizations/${orgId}/members/${uid}`).get();
  if (!['owner', 'admin', 'staff'].includes(member.get('role'))) {
    throw new HttpsError('permission-denied', 'Anda tidak punya akses untuk mengonfirmasi pembayaran.');
  }

  const invoiceRef = db.doc(`organizations/${orgId}/invoices/${invoiceId}`);
  const claimRef = invoiceRef.collection('claims').doc(claimId);
  return db.runTransaction(async tx => {
    const [invoice, claim, claims] = await Promise.all([
      tx.get(invoiceRef),
      tx.get(claimRef),
      tx.get(invoiceRef.collection('claims').where('status', '==', 'pending')),
    ]);
    if (!invoice.exists || !claim.exists) throw new HttpsError('not-found', 'Konfirmasi tidak ditemukan.');
    const c = claim.data() as ClaimInput & { status: string; proofPath?: string };
    if (c.status !== 'pending') throw new HttpsError('failed-precondition', 'Konfirmasi ini sudah diproses.');
    if (accept && normalizeStatus(invoice.get('status')) === 'void') {
      throw new HttpsError('failed-precondition', 'Invoice yang dibatalkan tidak bisa menerima pembayaran.');
    }

    const now = new Date().toISOString();
    let paymentId: string | undefined;
    if (accept) {
      const payment = invoiceRef.collection('payments').doc();
      paymentId = payment.id;
      tx.create(payment, {
        amount: c.amount,
        date: c.date,
        method: c.method,
        note: claimPaymentNote(c),
        ...(c.proofPath ? { proofPath: c.proofPath } : {}),
        source: 'manual',
        createdAt: now,
        createdBy: uid,
      });
    }
    tx.update(claimRef, {
      status: accept ? 'accepted' : 'rejected',
      resolvedAt: now,
      resolvedBy: uid,
      ...(paymentId ? { paymentId } : {}),
    });
    tx.update(invoiceRef, { pendingClaims: Math.max(claims.size - 1, 0) });
    return { status: accept ? 'accepted' : 'rejected', ...(paymentId ? { paymentId } : {}) };
  });
});

/**
 * A claim removed (with its invoice, or taken back) removes its proof file,
 * unless it was accepted: the payment it became keeps the file and removes it
 * itself. Keeps the invoice's count of waiting claims right.
 */
export const onClaimDeleted = onDocumentDeleted('organizations/{orgId}/invoices/{invoiceId}/claims/{claimId}', async event => {
  const claim = event.data?.data();
  if (!claim) return;
  if (claim.status !== 'accepted' && typeof claim.proofPath === 'string' && claim.proofPath) {
    await getStorage()
      .bucket()
      .file(claim.proofPath)
      .delete({ ignoreNotFound: true })
      .catch(error => logger.warn('Proof of a claim not removed', { path: claim.proofPath, error: String(error) }));
  }
  if (claim.status !== 'pending') return;
  const { orgId, invoiceId } = event.params;
  const db = getFirestore();
  const invoiceRef = db.doc(`organizations/${orgId}/invoices/${invoiceId}`);
  await db.runTransaction(async tx => {
    const invoice = await tx.get(invoiceRef);
    if (!invoice.exists) return;
    const pending = await tx.get(invoiceRef.collection('claims').where('status', '==', 'pending'));
    if (invoice.get('pendingClaims') !== pending.size) tx.update(invoiceRef, { pendingClaims: pending.size });
  });
});
