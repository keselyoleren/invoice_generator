import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { emailHtml, isEmail, pdfFilename, senderAddress } from '../../shared/emailMessage';
import { isPublicToken } from '../../shared/publicInvoice';

/** API key of Resend (resend.com). Set with `firebase functions:secrets:set RESEND_API_KEY`. */
export const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
/**
 * Sending address on a domain verified at Resend, e.g. `Tagihin <invoice@tagihin.app>`,
 * from functions/.env. Resend's test sender works only for the account's own email.
 * (Plain environment values: the emulator asks for every defined parameter.)
 */
export const emailFrom = () => (process.env.EMAIL_FROM ?? '').trim() || 'Tagihin <onboarding@resend.dev>';
/**
 * Address of the deployed app for the invoice link, e.g. https://tagihin.app,
 * from functions/.env. Optional: without it the app's own address is used.
 */
export const appUrl = () => (process.env.APP_URL ?? '').trim();

/** Emails one workspace can send per day (UTC), against abuse of the sending domain. */
const DAILY_LIMIT = 100;
/** Base64 of the attached PDF: about 6 MB of file. */
const MAX_ATTACHMENT = 8_000_000;

interface SendRequest {
  orgId?: unknown;
  invoiceId?: unknown;
  to?: unknown;
  subject?: unknown;
  message?: unknown;
  link?: unknown;
  attachment?: { filename?: unknown; contentBase64?: unknown } | null;
}

const text = (value: unknown, min: number, max: number) =>
  typeof value === 'string' && value.trim().length >= min && value.length <= max ? value.trim() : null;

export const emulated = () => process.env.FUNCTIONS_EMULATOR === 'true';

export const apiKey = () => {
  try {
    return RESEND_API_KEY.value();
  } catch {
    return '';
  }
};

/** An email as Resend takes it. */
export interface OutgoingEmail {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: string }[];
}

/** Sends through Resend; returns its message id. Throws when Resend refuses. */
export const postEmail = async (key: string, email: OutgoingEmail): Promise<string> => {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(email),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) throw new Error(body.message || `Resend ${res.status}`);
  return body.id ?? '';
};

/**
 * Sends an invoice by email (F5-04) for a member who may edit invoices: the
 * message as written, a button to the public link and the PDF made by the
 * app attached. Replies go to the workspace's email. A draft becomes sent;
 * every attempt is logged under the invoice's `deliveries`.
 *
 * Without an API key the Emulator Suite only logs the email, so the flow can
 * be tried locally; a deployed function refuses.
 */
export const sendInvoiceEmail = onCall({ secrets: [RESEND_API_KEY], memory: '512MiB' }, async request => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Masuk dulu untuk mengirim email.');
  const data = (request.data ?? {}) as SendRequest;
  const orgId = text(data.orgId, 1, 128);
  const invoiceId = text(data.invoiceId, 1, 128);
  const subject = text(data.subject, 1, 200);
  const message = text(data.message, 1, 5000);
  if (!orgId || !invoiceId || !subject || !message || !isEmail(data.to)) {
    throw new HttpsError('invalid-argument', 'Periksa alamat, subjek, dan pesan email.');
  }
  const to = data.to;
  const attachment = data.attachment
    ? { filename: pdfFilename(data.attachment.filename), content: data.attachment.contentBase64 }
    : null;
  if (attachment && (typeof attachment.content !== 'string' || attachment.content.length > MAX_ATTACHMENT || !/^[A-Za-z0-9+/=]+$/.test(attachment.content))) {
    throw new HttpsError('invalid-argument', 'Lampiran PDF tidak valid atau terlalu besar.');
  }

  const db = getFirestore();
  const member = await db.doc(`organizations/${orgId}/members/${uid}`).get();
  if (!['owner', 'admin', 'staff'].includes(member.get('role'))) {
    throw new HttpsError('permission-denied', 'Anda tidak punya akses untuk mengirim invoice ini.');
  }
  const invoiceRef = db.doc(`organizations/${orgId}/invoices/${invoiceId}`);
  const [org, invoice] = await Promise.all([db.doc(`organizations/${orgId}`).get(), invoiceRef.get()]);
  if (!invoice.exists) throw new HttpsError('not-found', 'Invoice tidak ditemukan.');
  if (invoice.get('status') === 'void') throw new HttpsError('failed-precondition', 'Invoice yang dibatalkan tidak bisa dikirim.');

  const key = apiKey();
  if (!key && !emulated()) {
    throw new HttpsError('failed-precondition', 'Pengiriman email belum diaktifkan. Hubungi admin aplikasi.');
  }

  // Daily quota per workspace.
  const day = new Date().toISOString().slice(0, 10);
  const counter = db.doc(`organizations/${orgId}/counters/email-${day}`);
  await db.runTransaction(async tx => {
    const sent = (await tx.get(counter)).get('count') ?? 0;
    if (sent >= DAILY_LIMIT) throw new HttpsError('resource-exhausted', `Batas ${DAILY_LIMIT} email per hari tercapai. Coba lagi besok.`);
    tx.set(counter, { count: sent + 1, updatedAt: new Date().toISOString() }, { merge: true });
  });

  const businessName = String(org.get('name') ?? '');
  const replyTo = org.get('email');
  const token = invoice.get('publicToken');
  const base = appUrl().replace(/\/+$/, '') || (typeof data.link === 'string' ? data.link.replace(/\/i\/.*$/, '') : '');
  const link = isPublicToken(token) && /^https?:\/\//.test(base) ? `${base}/i/${token}` : undefined;
  const english = invoice.get('language') === 'en';

  const email = {
    from: senderAddress(emailFrom(), businessName),
    to: [to],
    ...(isEmail(replyTo) ? { reply_to: replyTo } : {}),
    subject,
    text: message,
    html: emailHtml(message, {
      link,
      buttonLabel: english ? 'View invoice' : 'Lihat invoice',
      footer: english ? `Sent by ${businessName} with Tagihin` : `Dikirim oleh ${businessName} melalui Tagihin`,
    }),
    ...(attachment ? { attachments: [{ filename: attachment.filename, content: attachment.content }] } : {}),
  };

  const log = invoiceRef.collection('deliveries').doc();
  const now = new Date().toISOString();
  let providerId = '';
  try {
    if (key) {
      // The attachment was checked to be base64 text above.
      providerId = await postEmail(key, email as OutgoingEmail);
    } else {
      logger.info('Email not sent (emulator without RESEND_API_KEY)', { to, subject, attachment: attachment?.filename });
    }
  } catch (error) {
    logger.error('Sending invoice email failed', { orgId, invoiceId, error: String(error) });
    await log.set({ channel: 'email', to, status: 'failed', createdAt: now, createdBy: uid, error: String(error).slice(0, 300) });
    throw new HttpsError('internal', 'Email gagal dikirim. Coba lagi beberapa saat lagi.');
  }

  await log.set({ channel: 'email', to, status: 'sent', createdAt: now, createdBy: uid, ...(providerId ? { providerId } : {}), ...(key ? {} : { simulated: true }) });
  await invoiceRef.update({
    sendCount: FieldValue.increment(1),
    ...(invoice.get('status') === 'draft' ? { status: 'sent', updatedAt: now } : {}),
  });
  return { sent: true, simulated: !key };
});
