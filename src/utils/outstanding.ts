import type { Invoice } from '../types/invoice';
import { normalizeStatus } from '../../shared/invoiceStatus';

type Currency = Invoice['currency'];

/**
 * Amount still owed per currency.
 *
 * - Paid and void invoices owe nothing, and neither do drafts (not billed yet).
 * - A partially paid (DP) invoice owes its balance, unless a settlement invoice exists for it:
 *   the settlement invoice then carries the remaining amount.
 * - An unpaid settlement invoice owes its parent's balance (the DP is already
 *   paid), falling back to its own total when the parent is unknown.
 */
export const outstandingByCurrency = (invoices: Invoice[]): Partial<Record<Currency, number>> => {
  const byId = new Map(invoices.map(inv => [inv.id, inv]));
  const settled = new Set(
    invoices.filter(i => i.invoiceType === 'pelunasan' && i.parentInvoiceId).map(i => i.parentInvoiceId as string)
  );

  const result: Partial<Record<Currency, number>> = {};
  for (const inv of invoices) {
    const status = normalizeStatus(inv.status);
    if (status === 'paid' || status === 'void' || status === 'draft') continue;

    let owed: number;
    if (status === 'partially_paid') {
      if (settled.has(inv.id)) continue;
      owed = inv.balanceDue ?? inv.total;
    } else if (inv.invoiceType === 'pelunasan') {
      const parent = inv.parentInvoiceId ? byId.get(inv.parentInvoiceId) : undefined;
      owed = parent ? parent.balanceDue ?? parent.total : inv.total;
    } else {
      owed = inv.total;
    }

    if (!owed) continue;
    const currency: Currency = inv.currency || 'idr';
    result[currency] = (result[currency] ?? 0) + owed;
  }
  return result;
};
