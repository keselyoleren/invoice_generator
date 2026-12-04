import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInvoices } from '../context/InvoiceContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/format';
import ConfirmDialog from '../components/ConfirmDialog';
import { Badge, Button, ButtonLink, Card, EmptyState, Input, PageHeader, PageSpinner, StatusBadge } from '../components/ui';
import { ROUTES } from '../config/navigation';
import {
  Plus,
  CreditCard as Edit,
  Trash2,
  FileText,
  Search,
  CheckCircle2,
  Wallet,
  ArrowRight
} from 'lucide-react';
import { DisplayStatus, Invoice } from '../types/invoice';
import { displayStatus, normalizeStatus, todayIn } from '../../shared/invoiceStatus';
import { statusLabel } from '../utils/invoiceStatus';

type StatusFilter = 'all' | DisplayStatus;
const FILTERS: StatusFilter[] = ['all', 'overdue', 'sent', 'partially_paid', 'paid', 'draft', 'void'];

const InvoiceList: React.FC = () => {
  const navigate = useNavigate();
  const { invoices, deleteInvoice, loading } = useInvoices();
  const { showToast } = useToast();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Invoice | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  // Overdue is derived from the due date; computed once per visit of the page.
  const [today] = useState(() => todayIn());
  const shownStatus = useCallback((inv: Invoice) => displayStatus(inv, today), [today]);

  const closeDeleteDialog = useCallback(() => setPendingDelete(null), []);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { id } = pendingDelete;
    setDeletingId(id);
    try {
      await deleteInvoice(id);
      showToast('Invoice berhasil dihapus', 'success');
      setPendingDelete(null);
    } catch (error) {
      console.error('Failed to delete invoice', error);
      showToast('Gagal menghapus invoice', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredInvoices = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return invoices.filter(inv => {
      if (filter !== 'all' && shownStatus(inv) !== filter) return false;
      if (!keyword) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(keyword) ||
        inv.customer.name.toLowerCase().includes(keyword)
      );
    });
  }, [invoices, filter, search, shownStatus]);

  const hasSettlement = (dpInvoice: Invoice) =>
    invoices.some(i => i.parentInvoiceId === dpInvoice.id && i.invoiceType === 'pelunasan');

  const goToPelunasan = (inv: Invoice) => {
    navigate(ROUTES.newInvoice, { state: { parentInvoice: inv } });
  };

  if (loading) {
    return (
      <PageSpinner />
    );
  }

  return (
    <>
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <PageHeader
          title="Invoice"
          description="Kelola semua invoice, DP, dan pelunasan."
          actions={
            <ButtonLink to={ROUTES.newInvoice} icon={<Plus size={16} />} className="hidden sm:inline-flex">
              Invoice Baru
            </ButtonLink>
          }
        />

        {/* Filters */}
        {invoices.length > 0 && (
          <Card padding="sm" className="mb-4 sm:mb-6 flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Input
                type="search"
                leading={<Search size={16} />}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari invoice atau pelanggan..."
                aria-label="Cari invoice atau pelanggan"
              />
            </div>
            <div className="flex gap-1.5 sm:gap-2 overflow-x-auto -mx-1 px-1 sm:mx-0 sm:px-0 custom-scrollbar">
              {FILTERS.map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`shrink-0 px-3 py-2 text-xs font-semibold rounded-xl transition border ${filter === f ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'}`}
                >
                  {f === 'all' ? 'Semua' : statusLabel(f)}
                </button>
              ))}
            </div>
          </Card>
        )}

        {invoices.length === 0 ? (
          <EmptyState
            dashed
            icon={<FileText size={26} />}
            title="Belum ada invoice"
            description="Mulai dengan membuat invoice pertama Anda."
            action={<ButtonLink to="/create" icon={<Plus size={16} />}>Buat Invoice Baru</ButtonLink>}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredInvoices.length === 0 ? (
              <EmptyState title="Tidak ada invoice yang cocok" description="Ubah kata kunci atau filter status." />
            ) : (
              filteredInvoices.map((invoice) => {
                const shown = shownStatus(invoice);
                const isDp = normalizeStatus(invoice.status) === 'partially_paid';
                const isPelunasan = invoice.invoiceType === 'pelunasan';
                const settled = isDp && hasSettlement(invoice);
                return (
                  <div
                    key={invoice.id}
                    className="group bg-white rounded-2xl border border-neutral-100 hover:border-primary-200 hover:shadow-md transition-all p-3.5 sm:p-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className={`flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center ${isPelunasan ? 'bg-success-50 text-success-600' : isDp ? 'bg-primary-50 text-primary-700' : 'bg-neutral-50 text-neutral-600'}`}>
                          {isPelunasan ? <CheckCircle2 size={20} /> : isDp ? <Wallet size={20} /> : <FileText size={20} />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <p className="text-sm font-bold text-neutral-900 truncate">{invoice.invoiceNumber}</p>
                            <StatusBadge status={shown} />
                            {isPelunasan && <Badge tone="success">Pelunasan</Badge>}
                            {settled && <Badge>Dilunasi</Badge>}
                          </div>
                          <div className="mt-1 sm:mt-1.5 text-xs text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-medium text-neutral-700 truncate max-w-[60vw] sm:max-w-none">{invoice.customer.name}</span>
                            <span className="text-neutral-300">•</span>
                            <span>{formatDate(invoice.date, invoice.language)}</span>
                            {isPelunasan && invoice.parentInvoiceNumber && (
                              <>
                                <span className="text-neutral-300 hidden sm:inline">•</span>
                                <span className="inline-flex items-center gap-1 text-success-700 basis-full sm:basis-auto">
                                  <ArrowRight size={12} /> dari #{invoice.parentInvoiceNumber}
                                </span>
                              </>
                            )}
                          </div>
                          {isDp && (
                            <div className="mt-2 grid grid-cols-2 gap-2 max-w-md">
                              <div className="bg-primary-50 rounded-lg px-2.5 sm:px-3 py-1.5">
                                <p className="text-[9px] sm:text-[10px] font-semibold text-primary-800/70 uppercase tracking-wider">DP Masuk</p>
                                <p className="text-xs font-bold text-primary-950 truncate">
                                  {formatCurrency(invoice.downPaymentAmount || 0, invoice.currency)}
                                </p>
                              </div>
                              <div className="bg-warning-50 rounded-lg px-2.5 sm:px-3 py-1.5">
                                <p className="text-[9px] sm:text-[10px] font-semibold text-warning-700/70 uppercase tracking-wider">Sisa Tagihan</p>
                                <p className="text-xs font-bold text-warning-900 truncate">
                                  {formatCurrency(invoice.balanceDue ?? invoice.total, invoice.currency)}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 sm:gap-1 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 -mx-3.5 sm:mx-0 px-3.5 sm:px-0">
                        <p className="text-base sm:text-lg font-bold text-neutral-900">
                          {formatCurrency(invoice.total, invoice.currency)}
                        </p>
                        <div className="flex items-center gap-1.5">
                          {isDp && !settled && (
                            <Button
                              variant="success"
                              size="sm"
                              onClick={() => goToPelunasan(invoice)}
                              title="Buat invoice pelunasan"
                              aria-label={`Buat invoice pelunasan untuk ${invoice.invoiceNumber}`}
                              icon={<CheckCircle2 size={14} />}
                            >
                              <span className="hidden xs:inline">Pelunasan</span><span className="xs:hidden">Lunasi</span>
                            </Button>
                          )}
                          <ButtonLink
                            to={ROUTES.editInvoice(invoice.id)}
                            variant="secondary"
                            size="icon"
                            title="Edit invoice"
                            aria-label={`Edit invoice ${invoice.invoiceNumber}`}
                          >
                            <Edit size={14} aria-hidden />
                          </ButtonLink>
                          <Button
                            variant="secondary"
                            size="icon"
                            onClick={() => setPendingDelete(invoice)}
                            loading={deletingId === invoice.id}
                            title="Hapus invoice"
                            aria-label={`Hapus invoice ${invoice.invoiceNumber}`}
                            className="border-danger-200 text-danger-600 hover:bg-danger-50"
                          >
                            {deletingId !== invoice.id && <Trash2 size={14} aria-hidden />}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        destructive
        title="Hapus invoice?"
        description={
          pendingDelete && (
            <>
              Invoice <span className="font-semibold text-neutral-900">#{pendingDelete.invoiceNumber}</span>
              {pendingDelete.customer?.name && <> untuk {pendingDelete.customer.name}</>} akan dihapus permanen dan
              tidak bisa dikembalikan.
            </>
          )
        }
        confirmLabel="Hapus"
        loading={!!pendingDelete && deletingId === pendingDelete.id}
        onConfirm={confirmDelete}
        onCancel={closeDeleteDialog}
      />
    </>
  );
};

export default InvoiceList;
