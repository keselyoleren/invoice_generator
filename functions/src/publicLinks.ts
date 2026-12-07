import { isDeepStrictEqual } from 'node:util';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { fitPublicImages, isPublicToken, publicInvoiceData } from '../../shared/publicInvoice';
import { serverPatch } from './serverPatch';

const publicRef = (token: string) => getFirestore().doc(`publicInvoices/${token}`);

/** A public copy belongs to this invoice (a token can never take over another workspace's link). */
const ownedBy = (data: FirebaseFirestore.DocumentData | undefined, orgId: string, invoiceId: string) =>
  !!data && data.orgId === orgId && data.invoiceId === invoiceId;

const MAX_LOGO = 600_000;

/**
 * An image (logo, QRIS, signature, stamp) as something a visitor without access to the workspace
 * can show: an asset of this workspace becomes its data URL; a data URL or
 * https URL stays; anything else (another workspace's asset, old paths) is left out.
 */
const publicImage = async (orgId: string, logo: unknown): Promise<string> => {
  if (typeof logo !== 'string' || !logo) return '';
  const asset = /^asset:([^/]+)\/([A-Za-z0-9]+)$/.exec(logo);
  if (asset) {
    if (asset[1] !== orgId) return '';
    const snap = await getFirestore().doc(`organizations/${orgId}/assets/${asset[2]}`).get();
    const dataUrl = snap.get('dataUrl');
    return typeof dataUrl === 'string' && dataUrl.length <= MAX_LOGO ? dataUrl : '';
  }
  if (logo.startsWith('data:image/') && logo.length <= MAX_LOGO) return logo;
  if (logo.startsWith('https://')) return logo;
  return '';
};

const removePublic = async (token: string, orgId: string, invoiceId: string) => {
  const ref = publicRef(token);
  await getFirestore().runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.exists && ownedBy(snap.data(), orgId, invoiceId)) tx.delete(ref);
  });
};

/**
 * Keeps `publicInvoices/{token}` a copy of every invoice that has a public
 * link (F5-03): written when the link is made and after each change, removed
 * when the link is turned off, replaced or the invoice deleted. Waits while
 * the totals are being corrected, so a visitor never sees unchecked numbers.
 * Deleting an invoice also removes its delivery log and payments.
 */
export const syncPublicInvoice = onDocumentWritten('organizations/{orgId}/invoices/{invoiceId}', async event => {
  const { orgId, invoiceId } = event.params;
  const before = event.data?.before.exists ? event.data.before.data() : undefined;
  const after = event.data?.after.exists ? event.data.after.data() : undefined;
  const oldToken = isPublicToken(before?.publicToken) ? before.publicToken : null;
  const newToken = isPublicToken(after?.publicToken) ? after.publicToken : null;

  if (oldToken && oldToken !== newToken) await removePublic(oldToken, orgId, invoiceId);

  if (!after) {
    const db = getFirestore();
    await db.recursiveDelete(db.collection(`organizations/${orgId}/invoices/${invoiceId}/deliveries`));
    // Each removed payment also removes its proof file (onPaymentWritten).
    await db.recursiveDelete(db.collection(`organizations/${orgId}/invoices/${invoiceId}/payments`));
    // Each removed claim also removes its proof file (onClaimDeleted).
    await db.recursiveDelete(db.collection(`organizations/${orgId}/invoices/${invoiceId}/claims`));
    return;
  }
  if (!newToken || serverPatch(after)) return;

  const business = (after.business ?? {}) as Record<'logo' | 'qris' | 'signature' | 'stamp', unknown>;
  const [logo, qris, signature, stamp] = await Promise.all(
    [business.logo, business.qris, business.signature, business.stamp].map(image => publicImage(orgId, image))
  );
  const invoice = publicInvoiceData(after, fitPublicImages({ logo, qris, signature, stamp }));
  const ref = publicRef(newToken);
  await getFirestore().runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.exists && !ownedBy(snap.data(), orgId, invoiceId)) {
      logger.warn('Public token already used by another invoice', { orgId, invoiceId });
      return;
    }
    if (snap.exists && isDeepStrictEqual(snap.get('invoice'), invoice)) return;
    tx.set(ref, { orgId, invoiceId, invoice, syncedAt: new Date().toISOString() });
  });
});

/** Views closer together than this count once. */
const VIEW_WINDOW_MS = 10 * 60_000;

/**
 * Called by the public page: marks the invoice as seen by the customer
 * (`viewedAt` the first time, `lastViewedAt` and `viewCount` each time).
 * Visits by members of the workspace, e.g. checking their own link, are not
 * counted.
 */
export const recordInvoiceView = onCall({ cors: true }, async request => {
  const token = (request.data as { token?: unknown } | undefined)?.token;
  if (!isPublicToken(token)) throw new HttpsError('invalid-argument', 'Token tidak valid.');
  const db = getFirestore();
  const pub = await publicRef(token).get();
  if (!pub.exists) throw new HttpsError('not-found', 'Link tidak ditemukan.');
  const { orgId, invoiceId } = pub.data() as { orgId: string; invoiceId: string };

  if (request.auth) {
    const member = await db.doc(`organizations/${orgId}/members/${request.auth.uid}`).get();
    if (member.exists) return { recorded: false };
  }

  const ref = db.doc(`organizations/${orgId}/invoices/${invoiceId}`);
  const now = new Date();
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('publicToken') !== token) return { recorded: false };
    const last = snap.get('lastViewedAt');
    if (typeof last === 'string' && now.getTime() - Date.parse(last) < VIEW_WINDOW_MS) return { recorded: false };
    tx.update(ref, {
      viewedAt: snap.get('viewedAt') ?? now.toISOString(),
      lastViewedAt: now.toISOString(),
      viewCount: FieldValue.increment(1),
    });
    return { recorded: true };
  });
});
