import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Download, FileText, Plus, Search, Trash2, X } from 'lucide-react';
import { useInvoices } from '../context/InvoiceContext';
import { useOrders } from '../context/orders';
import { useInvoiceActions } from '../hooks/useInvoiceActions';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useWorkspaceExport } from '../hooks/useWorkspaceExport';
import InvoiceTable from '../components/invoice-list/InvoiceTable';
import InvoiceCards from '../components/invoice-list/InvoiceCards';
import { Button, ButtonLink, Card, EmptyState, Input, PageHeader, Select, Skeleton } from '../components/ui';
import { cn } from '../components/ui/cn';
import { displayStatus, normalizeStatus, todayIn } from '../../shared/invoiceStatus';
import { statusLabel } from '../utils/invoiceStatus';
import { PERIODS, type PeriodKey } from '../utils/dashboard';
import { filterInvoices, nextSort, sortInvoices, type Sort, type StatusFilter } from '../utils/invoiceList';
import { ROUTES } from '../config/navigation';
import type { Invoice } from '../types/invoice';

const FILTERS: StatusFilter[] = ['all', 'overdue', 'sent', 'partially_paid', 'paid', 'draft', 'void'];
const PAGE_SIZE = 25;
const SORT_OPTIONS = [
  { value: 'date:desc', label: 'Terbaru' },
  { value: 'date:asc', label: 'Terlama' },
  { value: 'dueDate:asc', label: 'Jatuh tempo terdekat' },
  { value: 'amount:desc', label: 'Jumlah terbesar' },
  { value: 'customer:asc', label: 'Pelanggan A–Z' },
];

const ListSkeleton = () => (
  <div className="space-y-2" aria-busy="true" aria-label="Memuat invoice">
    {Array.from({ length: 6 }, (_, i) => (
      <Skeleton key={i} className="h-16 w-full rounded-2xl" />
    ))}
  </div>
);

const InvoiceList: React.FC = () => {
  const { invoices, loading } = useInvoices();
  const { exportWorkbook, exporting } = useWorkspaceExport();
  const actions = useInvoiceActions();
  const orders = useOrders();
  const wide = useMediaQuery('(min-width: 768px)');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [period, setPeriod] = useState<PeriodKey>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>({ key: 'date', dir: 'desc' });
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [marking, setMarking] = useState(false);

  // Overdue is derived from the due date; computed once per visit of the page.
  const [today] = useState(() => todayIn());
  const shownStatus = useCallback((inv: Invoice) => displayStatus(inv, today), [today]);
  const settledIds = useMemo(
    () => new Set(invoices.filter(i => i.invoiceType === 'pelunasan' && i.parentInvoiceId).map(i => i.parentInvoiceId as string)),
    [invoices]
  );
  const isSettled = useCallback(
    (inv: Invoice) => normalizeStatus(inv.status) === 'partially_paid' && settledIds.has(inv.id),
    [settledIds]
  );

  const filtered = useMemo(
    () => sortInvoices(filterInvoices(invoices, { search, status: filter, period }, shownStatus, today), sort),
    [invoices, search, filter, period, shownStatus, today, sort]
  );
  const shown = filtered.slice(0, limit);

  // A new filter starts at the first page; selection keeps only what is still listed.
  useEffect(() => setLimit(PAGE_SIZE), [search, filter, period]);
  useEffect(() => {
    setSelected(prev => {
      const ids = new Set(filtered.map(i => i.id));
      const next = new Set([...prev].filter(id => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [filtered]);

  const select = (ids: string[], on: boolean) =>
    setSelected(prev => {
      const next = new Set(prev);
      ids.forEach(id => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  const selectedInvoices = filtered.filter(i => selected.has(i.id));

  const markPaid = async () => {
    setMarking(true);
    await actions.markPaid(selectedInvoices);
    setMarking(false);
    setSelected(new Set());
  };

  const menuItems = (inv: Invoice) => actions.menuItems(inv);
  const filtersActive = !!search.trim() || filter !== 'all' || period !== 'all';

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <PageHeader
        title="Invoice"
        description="Kelola semua invoice, DP, dan pelunasan."
        actions={
          <div className="flex gap-2">
            {orders.sheet && orders.canImport && orders.configured && (
              <Button variant="secondary" icon={<ClipboardList size={16} />} loading={orders.checking} onClick={orders.check}>
                Ambil pesanan
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<Download size={16} />}
              loading={exporting}
              onClick={exportWorkbook}
              disabled={invoices.length === 0}
              className="hidden sm:inline-flex"
            >
              Ekspor Excel
            </Button>
            <ButtonLink to={ROUTES.newInvoice} icon={<Plus size={16} />} className="hidden sm:inline-flex">
              Invoice Baru
            </ButtonLink>
          </div>
        }
      />

      {loading ? (
        <ListSkeleton />
      ) : invoices.length === 0 ? (
        <EmptyState
          dashed
          icon={<FileText size={26} />}
          title="Belum ada invoice"
          description="Mulai dengan membuat invoice pertama Anda."
          action={<ButtonLink to={ROUTES.newInvoice} icon={<Plus size={16} />}>Buat Invoice Baru</ButtonLink>}
        />
      ) : (
        <>
          <Card padding="sm" className="mb-4 space-y-3 sm:mb-6">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex-1">
                <Input
                  type="search"
                  leading={<Search size={16} />}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Cari nomor invoice atau pelanggan..."
                  aria-label="Cari invoice atau pelanggan"
                />
              </div>
              <Select aria-label="Periode tanggal invoice" value={period} onChange={e => setPeriod(e.target.value as PeriodKey)} className="sm:w-44">
                {PERIODS.map(p => (
                  <option key={p.key} value={p.key}>{p.key === 'all' ? 'Semua tanggal' : p.label}</option>
                ))}
              </Select>
              {!wide && (
                <Select
                  aria-label="Urutkan"
                  value={`${sort.key}:${sort.dir}`}
                  onChange={e => {
                    const [key, dir] = e.target.value.split(':') as [Sort['key'], Sort['dir']];
                    setSort({ key, dir });
                  }}
                >
                  {SORT_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              )}
            </div>
            <div className="custom-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="group" aria-label="Filter status">
              {FILTERS.map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    'shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                    filter === f ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                  )}
                >
                  {f === 'all' ? 'Semua' : statusLabel(f)}
                </button>
              ))}
            </div>
          </Card>

          {selected.size > 0 && (
            <div className="sticky top-14 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-primary-200 bg-primary-50 px-3 py-2 shadow-sm lg:top-2" role="region" aria-label="Aksi untuk invoice terpilih">
              <span className="mr-auto text-sm font-medium text-primary-900">{selected.size} dipilih</span>
              <Button size="sm" variant="secondary" icon={<CheckCircle2 size={14} />} loading={marking} onClick={markPaid}>
                Tandai lunas
              </Button>
              {actions.canDelete && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Trash2 size={14} />}
                  className="text-danger-700"
                  onClick={() => actions.requestDelete(selectedInvoices, () => setSelected(new Set()))}
                >
                  Hapus
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => setSelected(new Set())}>
                Batal
              </Button>
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada invoice yang cocok"
              description="Ubah kata kunci, status, atau periode."
              action={
                filtersActive && (
                  <Button variant="secondary" onClick={() => { setSearch(''); setFilter('all'); setPeriod('all'); }}>
                    Hapus filter
                  </Button>
                )
              }
            />
          ) : wide ? (
            <InvoiceTable
              invoices={shown}
              shownStatus={shownStatus}
              isSettled={isSettled}
              menuItems={menuItems}
              sort={sort}
              onSort={key => setSort(s => nextSort(s, key))}
              selected={selected}
              onSelect={select}
            />
          ) : (
            <InvoiceCards invoices={shown} shownStatus={shownStatus} isSettled={isSettled} menuItems={menuItems} />
          )}

          {filtered.length > 0 && (
            <div className="mt-4 flex flex-col items-center gap-2 text-sm text-neutral-500">
              <p aria-live="polite">
                Menampilkan {shown.length} dari {filtered.length} invoice
              </p>
              {shown.length < filtered.length && (
                <Button variant="secondary" onClick={() => setLimit(l => l + PAGE_SIZE)}>
                  Tampilkan {Math.min(PAGE_SIZE, filtered.length - shown.length)} lagi
                </Button>
              )}
            </div>
          )}
        </>
      )}

      {actions.dialog}
    </div>
  );
};

export default InvoiceList;
