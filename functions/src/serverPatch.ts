import { calculateTotals, totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus } from '../../shared/invoiceStatus';
import { paidSoFar, statusForPayments } from '../../shared/payments';

/**
 * What the server corrects in a stored invoice, or null when nothing: a status
 * name from an earlier app version (F2-08), a status that does not match the
 * recorded payments (F5-05), and totals that do not match the items and
 * payments (F2-07).
 *
 * Here recorded payments only move the status up (to partially paid or paid);
 * taking it back down when payments are removed is done where the payments are
 * counted (see onPaymentWritten), so an invoice marked paid by hand before
 * payments existed stays paid.
 */
export const serverPatch = (data: Record<string, unknown>): Record<string, unknown> | null => {
  let status = normalizeStatus(data.status);
  const amountPaid = typeof data.amountPaid === 'number' ? data.amountPaid : 0;
  if (amountPaid > 0) {
    const { total } = calculateTotals({ ...data, status });
    status = statusForPayments(status, total, paidSoFar({ ...data, status }));
  }

  const patch: Record<string, unknown> = { ...totalsPatch({ ...data, status }) };
  if (data.status !== status) patch.status = status;
  return Object.keys(patch).length ? patch : null;
};
