import React, { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, MapPin, Pencil, Phone, Plus, Receipt, Trash2 } from 'lucide-react';
import { useCustomers } from '../context/customers';
import { useInvoices } from '../context/InvoiceContext';
import { useOrg } from '../context/OrgContext';
import { useToast } from '../context/ToastContext';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import ConfirmDialog from '../components/ConfirmDialog';
import { Button, ButtonLink, Card, CardHeader, EmptyState, PageSpinner, StatusBadge } from '../components/ui';
import { customerStats, invoicesOfCustomer } from '../utils/customers';
import { formatCurrency, formatDate } from '../utils/format';
import { displayStatus, todayIn } from '../../shared/invoiceStatus';
import { ROUTES } from '../config/navigation';

const amounts = (byCurrency: Partial<Record<'idr' | 'usd', number>>) => {
  const parts = (['idr', 'usd'] as const).filter(c => byCurrency[c]).map(c => formatCurrency(byCurrency[c] as number, c));
  return parts.length ? parts : [formatCurrency(0, 'idr')];
};

const CustomerDetail: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { getCustomer, deleteCustomer, loading } = useCustomers();
  const { invoices, loading: invoicesLoading } = useInvoices();
  const { role } = useOrg();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [today] = useState(() => todayIn());
  const customer = getCustomer(id);

  const mine = useMemo(() => (customer ? invoicesOfCustomer(customer, invoices) : []), [customer, invoices]);
  const stats = useMemo(() => customerStats(mine, invoices), [mine, invoices]);

  if (loading || invoicesLoading) return <PageSpinner />;
  if (!customer) return <Navigate to={ROUTES.customers} replace />;

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteCustomer(customer.id);
      showToast('Pelanggan dihapus', 'success');
      navigate(ROUTES.customers, { replace: true });
    } catch (error) {
      console.error('Failed to delete customer', error);
      showToast('Gagal menghapus pelanggan', 'error');
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
      <ButtonLink to={ROUTES.customers} variant="ghost" size="sm" icon={<ArrowLeft size={16} />} className="-ml-2 mb-3">
        Semua pelanggan
      </ButtonLink>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">{customer.name}</h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
            {customer.phone && <span className="inline-flex items-center gap-1.5"><Phone size={14} aria-hidden /> {customer.phone}</span>}
            {customer.email && <a href={`mailto:${customer.email}`} className="inline-flex items-center gap-1.5 hover:text-primary-800"><Mail size={14} aria-hidden /> {customer.email}</a>}
            {customer.address && <span className="inline-flex items-start gap-1.5 whitespace-pre-line"><MapPin size={14} className="mt-0.5 shrink-0" aria-hidden /> {customer.address}</span>}
          </div>
          {customer.taxId && <p className="mt-1 text-xs text-neutral-500">NPWP {customer.taxId}</p>}
          {customer.notes && <p className="mt-2 max-w-prose rounded-lg bg-neutral-100 px-3 py-2 text-sm text-neutral-700">{customer.notes}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <ButtonLink to={ROUTES.newInvoice} state={{ customerId: customer.id }} icon={<Plus size={16} />}>
            Buat invoice
          </ButtonLink>
          <Button variant="secondary" icon={<Pencil size={16} />} onClick={() => setEditing(true)}>
            Edit
          </Button>
          {(role === 'owner' || role === 'admin') && (
            <Button variant="secondary" size="icon" aria-label="Hapus pelanggan" title="Hapus pelanggan" onClick={() => setConfirmDelete(true)} className="text-danger-600 hover:bg-danger-50">
              <Trash2 size={16} aria-hidden />
            </Button>
          )}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        <Card padding="sm" className="sm:p-5">
          <p className="text-xs font-medium text-neutral-500">Total ditagih</p>
          {amounts(stats.billed).map(a => <p key={a} className="mt-1 truncate text-lg font-bold text-neutral-900 sm:text-xl">{a}</p>)}
        </Card>
        <Card padding="sm" className="sm:p-5">
          <p className="text-xs font-medium text-neutral-500">Belum dibayar</p>
          {amounts(stats.outstanding).map(a => <p key={a} className="mt-1 truncate text-lg font-bold text-neutral-900 sm:text-xl">{a}</p>)}
        </Card>
        <Card padding="sm" className="col-span-2 sm:col-span-1 sm:p-5">
          <p className="text-xs font-medium text-neutral-500">Invoice</p>
          <p className="mt-1 text-lg font-bold text-neutral-900 sm:text-xl">{stats.invoiceCount}</p>
          {stats.lastInvoiceDate && <p className="text-xs text-neutral-500">Terakhir {formatDate(stats.lastInvoiceDate, 'id')}</p>}
        </Card>
      </div>

      <Card padding="sm" className="sm:p-5">
        <CardHeader title="Riwayat invoice" className="mb-3 px-1" />
        {mine.length === 0 ? (
          <EmptyState icon={<Receipt size={24} />} title="Belum ada invoice" description="Invoice untuk pelanggan ini akan muncul di sini." className="border-0 py-8" />
        ) : (
          <ul className="-mx-1 divide-y divide-neutral-100">
            {mine.map(inv => (
              <li key={inv.id}>
                <Link to={ROUTES.invoice(inv.id)} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-neutral-900">{inv.invoiceNumber}</span>
                      <StatusBadge status={displayStatus(inv, today)} />
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {formatDate(inv.date, inv.language)} · jatuh tempo {formatDate(inv.dueDate, inv.language)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-neutral-900">{formatCurrency(inv.total, inv.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CustomerFormModal open={editing} onClose={() => setEditing(false)} customer={customer} />
      <ConfirmDialog
        open={confirmDelete}
        destructive
        title="Hapus pelanggan?"
        description={<><span className="font-semibold text-neutral-900">{customer.name}</span> dihapus dari daftar. Invoice yang sudah dibuat tidak berubah.</>}
        confirmLabel="Hapus"
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
};

export default CustomerDetail;
