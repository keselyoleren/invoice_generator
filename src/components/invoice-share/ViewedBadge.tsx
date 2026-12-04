import { Eye } from 'lucide-react';
import { formatDateTime } from '../../utils/format';
import type { DisplayStatus, Invoice } from '../../types/invoice';

/**
 * "Dilihat": the customer opened the public link (F5-03). Shown while the
 * invoice still waits for payment, where it tells what to do next.
 */
const ViewedBadge = ({ invoice, status }: { invoice: Invoice; status: DisplayStatus }) => {
  if (!invoice.viewedAt || !['sent', 'partially_paid', 'overdue'].includes(status)) return null;
  const when = formatDateTime(invoice.lastViewedAt || invoice.viewedAt, invoice.language);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800 ring-1 ring-inset ring-primary-200"
      title={`Dilihat pelanggan · ${when}`}
    >
      <Eye size={12} aria-hidden /> Dilihat
      <span className="sr-only">pelanggan, {when}</span>
    </span>
  );
};

export default ViewedBadge;
