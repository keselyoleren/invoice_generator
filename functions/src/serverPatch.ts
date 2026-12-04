import { totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus } from '../../shared/invoiceStatus';

/**
 * What the server corrects in a stored invoice, or null when nothing: totals
 * that do not match the items (F2-07) and a status name from an earlier app
 * version (F2-08).
 */
export const serverPatch = (data: Record<string, unknown>): Record<string, unknown> | null => {
  const patch: Record<string, unknown> = { ...totalsPatch(data) };
  const status = normalizeStatus(data.status);
  if (data.status !== status) patch.status = status;
  return Object.keys(patch).length ? patch : null;
};
