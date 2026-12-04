import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useInvoices } from '../context/InvoiceContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useOrg } from '../context/OrgContext';
import { formatCurrency, formatDate } from '../utils/format';
import { outstandingByCurrency } from '../utils/outstanding';
import ConfirmDialog from '../components/ConfirmDialog';
import BrandLogo from '../components/BrandLogo';
import {
  Plus,
  CreditCard as Edit,
  Trash2,
  FileText,
  LogOut,
  Search,
  CheckCircle2,
  AlertCircle,
  Wallet,
  ArrowRight,
  Receipt,
  TrendingUp,
  Settings as SettingsIcon
} from 'lucide-react';
import { DisplayStatus, Invoice } from '../types/invoice';
import { displayStatus, normalizeStatus, todayIn } from '../../shared/invoiceStatus';
import { statusLabel, statusStyle } from '../utils/invoiceStatus';

type StatusFilter = 'all' | DisplayStatus;
const FILTERS: StatusFilter[] = ['all', 'overdue', 'sent', 'partially_paid', 'paid', 'draft', 'void'];

const InvoiceList: React.FC = () => {
  const navigate = useNavigate();
  const { invoices, deleteInvoice, loading } = useInvoices();
  const { logout, user } = useAuth();
  const { showToast } = useToast();
  const { organization } = useOrg();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Invoice | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Failed to logout', error);
    }
  };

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

  const stats = useMemo(() => {
    const totalInvoices = invoices.length;
    const overdue = invoices.filter(i => shownStatus(i) === 'overdue').length;
    const dp = invoices.filter(i => normalizeStatus(i.status) === 'partially_paid').length;
    const outstanding = outstandingByCurrency(invoices);
    return { totalInvoices, overdue, dp, outstanding };
  }, [invoices, shownStatus]);

  const outstandingEntries = (['idr', 'usd'] as const)
    .filter(c => stats.outstanding[c])
    .map(c => [c, stats.outstanding[c] as number] as const);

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
    navigate('/create', { state: { parentInvoice: inv } });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-700"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <div className="container mx-auto px-3 sm:px-4 py-5 sm:py-8 max-w-6xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 mb-5 sm:mb-8">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl">
              <BrandLogo markClassName="h-8 w-8 sm:h-9 sm:w-9" />
            </h1>
            <p className="text-neutral-500 mt-1 text-xs sm:text-sm">
              Hai, <span className="font-medium text-neutral-700">{user?.displayName}</span>
              {organization?.name && <> · <span className="font-medium text-neutral-700">{organization.name}</span></>} — kelola semua invoice & pelunasan di satu tempat.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              to="/settings"
              aria-label="Pengaturan"
              title="Pengaturan"
              className="flex-1 sm:flex-none inline-flex items-center justify-center px-3 sm:px-4 py-2 border border-neutral-200 rounded-xl shadow-sm text-sm font-medium text-neutral-700 bg-white hover:bg-neutral-50 transition"
            >
              <SettingsIcon size={16} className="sm:mr-2" aria-hidden />
              <span className="hidden sm:inline">Pengaturan</span>
            </Link>
            <button
              onClick={handleLogout}
              aria-label="Logout"
              className="flex-1 sm:flex-none inline-flex items-center justify-center px-3 sm:px-4 py-2 border border-neutral-200 rounded-xl shadow-sm text-sm font-medium text-neutral-700 bg-white hover:bg-neutral-50 transition"
            >
              <LogOut size={16} className="sm:mr-2" />
              <span className="hidden sm:inline">Logout</span>
            </button>
            <Link
              to="/create"
              className="flex-1 sm:flex-none inline-flex items-center justify-center px-4 py-2 rounded-xl shadow-md text-sm font-semibold text-white bg-primary-700 hover:bg-primary-800 transition active:scale-95"
            >
              <Plus size={16} className="mr-2" /> Invoice Baru
            </Link>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4 mb-5 sm:mb-8">
          <div className="bg-white rounded-2xl p-3 sm:p-5 border border-neutral-100 shadow-sm">
            <div className="flex items-center gap-1.5 sm:gap-2 text-neutral-500 text-[10px] sm:text-xs font-semibold uppercase tracking-wider">
              <Receipt size={12} /> Total
            </div>
            <p className="text-xl sm:text-2xl font-bold text-neutral-900 mt-1.5 sm:mt-2">{stats.totalInvoices}</p>
          </div>
          <div className="bg-white rounded-2xl p-3 sm:p-5 border border-neutral-100 shadow-sm">
            <div className="flex items-center gap-1.5 sm:gap-2 text-danger-600 text-[10px] sm:text-xs font-semibold uppercase tracking-wider">
              <AlertCircle size={12} /> Jatuh Tempo
            </div>
            <p className={`text-xl sm:text-2xl font-bold mt-1.5 sm:mt-2 ${stats.overdue ? 'text-danger-700' : 'text-neutral-900'}`}>{stats.overdue}</p>
          </div>
          <div className="bg-white rounded-2xl p-3 sm:p-5 border border-neutral-100 shadow-sm">
            <div className="flex items-center gap-1.5 sm:gap-2 text-primary-700 text-[10px] sm:text-xs font-semibold uppercase tracking-wider">
              <Wallet size={12} /> DP Aktif
            </div>
            <p className="text-xl sm:text-2xl font-bold text-neutral-900 mt-1.5 sm:mt-2">{stats.dp}</p>
          </div>
          <div className="bg-warning-50 rounded-2xl p-3 sm:p-5 border border-warning-100 shadow-sm">
            <div className="flex items-center gap-1.5 sm:gap-2 text-warning-700 text-[10px] sm:text-xs font-semibold uppercase tracking-wider">
              <TrendingUp size={12} /> Outstanding
            </div>
            {outstandingEntries.length === 0 ? (
              <p className="text-sm sm:text-xl font-bold text-warning-900 mt-1.5 sm:mt-2 truncate">{formatCurrency(0, 'idr')}</p>
            ) : (
              <div className="mt-1.5 sm:mt-2 space-y-0.5">
                {outstandingEntries.map(([currency, amount]) => (
                  <p
                    key={currency}
                    className={`font-bold text-warning-900 truncate ${outstandingEntries.length > 1 ? 'text-xs sm:text-base' : 'text-sm sm:text-xl'}`}
                  >
                    {formatCurrency(amount, currency)}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Filters */}
        {invoices.length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 p-3 sm:p-4 mb-4 sm:mb-6 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari invoice atau pelanggan..."
                aria-label="Cari invoice atau pelanggan"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-neutral-200 focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none"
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
          </div>
        )}

        {invoices.length === 0 ? (
          <div className="text-center py-12 sm:py-16 bg-white rounded-2xl border border-dashed border-neutral-200">
            <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary-50 text-primary-700 mb-4">
              <FileText size={26} />
            </div>
            <h3 className="text-base font-semibold text-neutral-900">Belum ada invoice</h3>
            <p className="mt-1 text-sm text-neutral-500 px-4">Mulai dengan membuat invoice pertama Anda.</p>
            <div className="mt-6">
              <Link
                to="/create"
                className="inline-flex items-center px-5 py-2.5 shadow-sm text-sm font-semibold rounded-xl text-white bg-primary-700 hover:bg-primary-800 active:scale-95 transition"
              >
                <Plus size={16} className="mr-2" /> Buat Invoice Baru
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredInvoices.length === 0 ? (
              <div className="bg-white text-center py-10 rounded-2xl border border-neutral-100 text-sm text-neutral-500">
                Tidak ada invoice yang cocok dengan filter.
              </div>
            ) : (
              filteredInvoices.map((invoice) => {
                const shown = shownStatus(invoice);
                const style = statusStyle(shown);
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
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border ${style.badge}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`}></span>
                              {statusLabel(shown)}
                            </span>
                            {isPelunasan && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-success-50 text-success-700 border border-success-200">
                                Pelunasan
                              </span>
                            )}
                            {settled && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-neutral-100 text-neutral-600 border border-neutral-200">
                                Dilunasi
                              </span>
                            )}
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
                            <button
                              onClick={() => goToPelunasan(invoice)}
                              title="Buat invoice pelunasan"
                              aria-label={`Buat invoice pelunasan untuk ${invoice.invoiceNumber}`}
                              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-success-600 hover:bg-success-700 shadow-sm active:scale-95 transition"
                            >
                              <CheckCircle2 size={14} /> <span className="hidden xs:inline">Pelunasan</span><span className="xs:hidden">Lunasi</span>
                            </button>
                          )}
                          <Link
                            to={`/edit/${invoice.id}`}
                            title="Edit invoice"
                            aria-label={`Edit invoice ${invoice.invoiceNumber}`}
                            className="p-2 border border-neutral-200 rounded-lg text-neutral-600 hover:bg-neutral-50 active:scale-95 transition"
                          >
                            <Edit size={14} />
                          </Link>
                          <button
                            onClick={() => setPendingDelete(invoice)}
                            disabled={deletingId === invoice.id}
                            title="Hapus invoice"
                            aria-label={`Hapus invoice ${invoice.invoiceNumber}`}
                            className="p-2 border border-danger-200 rounded-lg text-danger-600 hover:bg-danger-50 disabled:opacity-50 active:scale-95 transition"
                          >
                            {deletingId === invoice.id ? (
                              <div className="animate-spin h-3.5 w-3.5 border-b-2 border-danger-600 rounded-full"></div>
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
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
    </div>
  );
};

export default InvoiceList;
