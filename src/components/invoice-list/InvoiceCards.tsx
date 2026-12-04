import { Link } from 'react-router-dom';
import { StatusBadge, type DropdownItem } from '../ui';
import { formatDate } from '../../utils/format';
import { ROUTES } from '../../config/navigation';
import type { DisplayStatus, Invoice } from '../../types/invoice';
import { Amount, RowMenu, TypeBadges } from './InvoiceRowParts';
import ViewedBadge from '../invoice-share/ViewedBadge';

interface InvoiceCardsProps {
  invoices: Invoice[];
  shownStatus: (inv: Invoice) => DisplayStatus;
  isSettled: (inv: Invoice) => boolean;
  menuItems: (inv: Invoice) => DropdownItem[];
}

/** Phone list: one card per invoice, the card opens it, "⋯" for the rest. */
const InvoiceCards = ({ invoices, shownStatus, isSettled, menuItems }: InvoiceCardsProps) => (
  <ul className="space-y-2">
    {invoices.map(inv => (
      <li key={inv.id} data-invoice={inv.invoiceNumber} className="relative rounded-2xl border border-neutral-100 bg-white shadow-sm">
        <Link to={ROUTES.invoice(inv.id)} className="block rounded-2xl p-3.5 pr-12 active:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold text-neutral-900">{inv.invoiceNumber}</span>
            <StatusBadge status={shownStatus(inv)} />
            <ViewedBadge invoice={inv} status={shownStatus(inv)} />
            <TypeBadges invoice={inv} settled={isSettled(inv)} />
          </div>
          <p className="mt-1 truncate text-sm text-neutral-700">{inv.customer?.name}</p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <p className="text-xs text-neutral-500">
              {formatDate(inv.date, inv.language)}
              <br />
              jatuh tempo {formatDate(inv.dueDate, inv.language)}
            </p>
            <Amount invoice={inv} />
          </div>
        </Link>
        <div className="absolute right-2 top-2">
          <RowMenu invoice={inv} items={menuItems(inv)} />
        </div>
      </li>
    ))}
  </ul>
);

export default InvoiceCards;
