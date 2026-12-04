import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import * as logger from 'firebase-functions/logger';
import { totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus } from '../../shared/invoiceStatus';

// Same region as the Firestore database (us-west2): triggers must run where the data lives.
setGlobalOptions({ region: 'us-west2', maxInstances: 10 });

initializeApp();

/**
 * What the server corrects in a stored invoice, or null when nothing: totals
 * that do not match the items (F2-07) and a status name from an earlier app
 * version (F2-08).
 */
const serverPatch = (data: Record<string, unknown>): Record<string, unknown> | null => {
  const patch: Record<string, unknown> = { ...totalsPatch(data) };
  const status = normalizeStatus(data.status);
  if (data.status !== status) patch.status = status;
  return Object.keys(patch).length ? patch : null;
};

/**
 * Keeps an invoice's totals true to its items (F2-07) and its status a current
 * code (F2-08). The app never writes subtotal, taxTotal, total or balanceDue
 * (firestore.rules refuse them); after every create or update this computes
 * them, and clamps the down payment, with the same code the app uses for its
 * preview. A status from an earlier app version becomes its current code.
 *
 * Writing the result triggers this function once more; that run finds nothing
 * to change and stops.
 */
export const recomputeInvoiceTotals = onDocumentWritten('organizations/{orgId}/invoices/{invoiceId}', async event => {
  const after = event.data?.after;
  if (!after?.exists || !serverPatch(after.data() ?? {})) return;

  // Recompute from the current document, not the event's copy: when edits come
  // quickly one after another, an older event must not store older totals.
  const written = await getFirestore().runTransaction(async tx => {
    const snap = await tx.get(after.ref);
    const patch = snap.exists ? serverPatch(snap.data() ?? {}) : null;
    if (patch) tx.update(after.ref, patch);
    return patch;
  });

  if (written) logger.debug('Invoice corrected', { path: after.ref.path, ...written });
});
