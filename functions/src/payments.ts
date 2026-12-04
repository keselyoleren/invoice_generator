import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import * as logger from 'firebase-functions/logger';
import { calculateTotals, totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus } from '../../shared/invoiceStatus';
import { isPaymentDate, legacyDownPayment, statusForPayments, sumPayments } from '../../shared/payments';

/**
 * Keeps an invoice in step with its payments (F5-05): whenever a payment is
 * recorded or removed, adds them all up into `amountPaid` and sets the balance
 * and status (partially paid, paid, or back to sent when none are left).
 *
 * A down payment stored on the invoice by an earlier version is first turned
 * into a payment record, in the same transaction, so it is counted once.
 * Removing a payment also removes its proof file.
 */
export const onPaymentWritten = onDocumentWritten(
  'organizations/{orgId}/invoices/{invoiceId}/payments/{paymentId}',
  async event => {
    const { orgId, invoiceId } = event.params;
    const db = getFirestore();
    const invoiceRef = db.doc(`organizations/${orgId}/invoices/${invoiceId}`);

    const removed = event.data?.before.exists && !event.data.after.exists ? event.data.before.data() : undefined;
    if (typeof removed?.proofPath === 'string' && removed.proofPath) {
      await getStorage()
        .bucket()
        .file(removed.proofPath)
        .delete({ ignoreNotFound: true })
        .catch(error => logger.warn('Proof of payment not removed', { path: removed.proofPath, error: String(error) }));
    }

    const update = await db.runTransaction(async tx => {
      const invoice = await tx.get(invoiceRef);
      if (!invoice.exists) return null; // deleted with its payments
      const data = invoice.data() ?? {};
      const payments = await tx.get(invoiceRef.collection('payments'));

      let amountPaid = sumPayments(payments.docs.map(d => d.data()));
      const patch: Record<string, unknown> = {};

      const downPayment = legacyDownPayment(data);
      if (downPayment > 0) {
        tx.set(invoiceRef.collection('payments').doc(), {
          amount: downPayment,
          date: isPaymentDate(data.date) ? data.date : new Date().toISOString().slice(0, 10),
          method: 'other',
          source: 'down_payment',
          createdAt: new Date().toISOString(),
          createdBy: typeof data.createdBy === 'string' ? data.createdBy : 'system',
        });
        amountPaid += downPayment;
        Object.assign(patch, { downPaymentMode: 'percentage', downPaymentPercentage: 0, downPaymentAmount: 0 });
      }

      const current = { ...data, ...patch, amountPaid };
      const { total } = calculateTotals(current);
      const status = statusForPayments(normalizeStatus(data.status), total, amountPaid, { demote: true });
      if (data.amountPaid !== amountPaid) patch.amountPaid = amountPaid;
      if (data.status !== status) patch.status = status;
      Object.assign(patch, totalsPatch({ ...current, status }));

      if (Object.keys(patch).length) tx.update(invoiceRef, patch);
      return Object.keys(patch).length ? patch : null;
    });

    if (update) logger.debug('Invoice payments counted', { path: invoiceRef.path, ...update });
  }
);
