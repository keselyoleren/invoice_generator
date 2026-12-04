import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { StatusBadge, Table, TBody, Td, Th, THead, Tr, type DropdownItem } from '../ui';
import { cn } from '../ui/cn';
import { formatDate } from '../../utils/format';
import { ROUTES } from '../../config/navigation';
import type { Sort, SortKey } from '../../utils/invoiceList';
import type { DisplayStatus, Invoice } from '../../types/invoice';
import { Amount, RowMenu, TypeBadges } from './InvoiceRowParts';
import ViewedBadge from '../invoice-share/ViewedBadge';

interface InvoiceTableProps {
  invoices: Invoice[];
  shownStatus: (inv: Invoice) => DisplayStatus;
  isSettled: (inv: Invoice) => boolean;
  menuItems: (inv: Invoice) => DropdownItem[];
  sort: Sort;
  onSort: (key: SortKey) => void;
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
}

const checkbox = 'h-4 w-4 rounded border-neutral-300 text-primary-700 focus:ring-primary-600';

/** Desktop list: sortable columns, row selection and a "⋯" menu per row. */
const InvoiceTable = ({ invoices, shownStatus, isSettled, menuItems, sort, onSort, selected, onSelect }: InvoiceTableProps) => {
  const navigate = useNavigate();
  const allOn = invoices.length > 0 && invoices.every(i => selected.has(i.id));
  const someOn = !allOn && invoices.some(i => selected.has(i.id));

  const SortHeader = ({ k, children, align }: { k: SortKey; children: string; align?: 'right' }) => {
    const active = sort.key === k;
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <Th align={align} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          onClick={() => onSort(k)}
          className={cn('inline-flex items-center gap-1 rounded hover:text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600', active && 'text-neutral-900')}
        >
          {children}
          <Icon size={12} aria-hidden className={active ? undefined : 'opacity-40'} />
        </button>
      </Th>
    );
  };

  return (
    <Table>
      <THead>
        <Tr>
          <Th className="w-10">
            <input
              type="checkbox"
              className={checkbox}
              aria-label="Pilih semua invoice yang tampil"
              checked={allOn}
              ref={el => {
                if (el) el.indeterminate = someOn;
              }}
              onChange={e => onSelect(invoices.map(i => i.id), e.target.checked)}
            />
          </Th>
          <SortHeader k="number">Nomor</SortHeader>
          <SortHeader k="customer">Pelanggan</SortHeader>
          <SortHeader k="date">Tanggal</SortHeader>
          <SortHeader k="dueDate">Jatuh tempo</SortHeader>
          <Th>Status</Th>
          <SortHeader k="amount" align="right">Jumlah</SortHeader>
          <Th className="w-12"><span className="sr-only">Aksi</span></Th>
        </Tr>
      </THead>
      <TBody>
        {invoices.map(inv => (
          <Tr
            key={inv.id}
            data-invoice={inv.invoiceNumber}
            className={cn('cursor-pointer', selected.has(inv.id) && 'bg-primary-50/50')}
            onClick={() => navigate(ROUTES.invoice(inv.id))}
          >
            <Td onClick={e => e.stopPropagation()}>
              <input
                type="checkbox"
                className={checkbox}
                aria-label={`Pilih invoice ${inv.invoiceNumber}`}
                checked={selected.has(inv.id)}
                onChange={e => onSelect([inv.id], e.target.checked)}
              />
            </Td>
            <Td>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-neutral-900">{inv.invoiceNumber}</span>
                <TypeBadges invoice={inv} settled={isSettled(inv)} />
              </div>
            </Td>
            <Td className="max-w-[14rem] truncate text-neutral-700">{inv.customer?.name}</Td>
            <Td className="whitespace-nowrap text-neutral-600">{formatDate(inv.date, inv.language)}</Td>
            <Td className="whitespace-nowrap text-neutral-600">{formatDate(inv.dueDate, inv.language)}</Td>
            <Td>
              <div className="flex flex-wrap items-center gap-1">
                <StatusBadge status={shownStatus(inv)} />
                <ViewedBadge invoice={inv} status={shownStatus(inv)} />
              </div>
            </Td>
            <Td align="right"><Amount invoice={inv} /></Td>
            <Td onClick={e => e.stopPropagation()}>
              <RowMenu invoice={inv} items={menuItems(inv)} />
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
};

export default InvoiceTable;
