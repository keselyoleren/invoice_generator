import { MoreHorizontal } from 'lucide-react';
import { Badge, Dropdown, type DropdownItem } from '../ui';
import { formatCurrency } from '../../utils/format';
import type { Invoice } from '../../types/invoice';

/**
 * "Pelunasan" or "Dilunasi" next to the number, and "Cek pembayaran" while a
 * customer's "Saya sudah bayar" waits to be checked.
 */
export const TypeBadges = ({ invoice, settled }: { invoice: Invoice; settled: boolean }) => (
  <>
    {invoice.invoiceType === 'pelunasan' && <Badge tone="success">Pelunasan</Badge>}
    {settled && <Badge>Dilunasi</Badge>}
    {(invoice.pendingClaims ?? 0) > 0 && <Badge tone="warning">Cek pembayaran</Badge>}
  </>
);

/** Total, and what is left when part was paid. */
export const Amount = ({ invoice, align = 'right' }: { invoice: Invoice; align?: 'left' | 'right' }) => {
  const left = invoice.balanceDue ?? invoice.total;
  return (
    <div className={align === 'right' ? 'text-right' : undefined}>
      <p className="font-semibold tabular-nums text-neutral-900">{formatCurrency(invoice.total, invoice.currency)}</p>
      {invoice.downPaymentAmount && left > 0 && left !== invoice.total ? (
        <p className="text-xs tabular-nums text-neutral-500">sisa {formatCurrency(left, invoice.currency)}</p>
      ) : null}
    </div>
  );
};

export const RowMenu = ({ invoice, items }: { invoice: Invoice; items: DropdownItem[] }) => (
  <Dropdown
    label={`Aksi untuk invoice ${invoice.invoiceNumber}`}
    trigger={<MoreHorizontal size={18} aria-hidden />}
    triggerClassName="inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
    items={items}
  />
);
