import React, { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText, Plus } from 'lucide-react';
import { useInvoices } from '../context/InvoiceContext';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import InvoiceStats from '../components/InvoiceStats';
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader, PageSpinner, StatusBadge } from '../components/ui';
import { displayStatus, isOpenStatus, normalizeStatus, todayIn } from '../../shared/invoiceStatus';
import { formatCurrency, formatDate } from '../utils/format';
import { ROUTES } from '../config/navigation';
import type { Invoice } from '../types/invoice';

const LIST_SIZE = 5;

const InvoiceRow = ({ invoice, today, meta }: { invoice: Invoice; today: string; meta: React.ReactNode }) => (
  <li>
    <Link
      to={ROUTES.editInvoice(invoice.id)}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-neutral-900">{invoice.invoiceNumber}</span>
          <StatusBadge status={displayStatus(invoice, today)} />
        </div>
        <p className="mt-0.5 truncate text-xs text-neutral-500">
          {invoice.customer.name} · {meta}
        </p>
      </div>
      <span className="shrink-0 text-sm font-bold text-neutral-900">
        {formatCurrency(invoice.balanceDue ?? invoice.total, invoice.currency)}
      </span>
    </Link>
  </li>
);

const Dashboard: React.FC = () => {
  const { invoices, loading } = useInvoices();
  const { user } = useAuth();
  const { organization } = useOrg();
  const [today] = useState(() => todayIn());
  const shownStatus = useCallback((inv: Invoice) => displayStatus(inv, today), [today]);

  // Unpaid invoices, the earliest due first (overdue ones come first).
  const toCollect = useMemo(() => {
    // A DP invoice with a settlement invoice is collected through the settlement.
    const settled = new Set(invoices.filter(i => i.invoiceType === 'pelunasan').map(i => i.parentInvoiceId));
    return invoices
      .filter(inv => isOpenStatus(normalizeStatus(inv.status)) && inv.dueDate && !settled.has(inv.id))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, LIST_SIZE);
  }, [invoices]);
  const recent = useMemo(
    () => [...invoices].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, LIST_SIZE),
    [invoices]
  );

  if (loading) return <PageSpinner />;

  const firstName = user?.displayName?.split(' ')[0];

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <PageHeader
        title={firstName ? `Halo, ${firstName}` : 'Dashboard'}
        description={organization?.name ? `Ringkasan tagihan ${organization.name}.` : 'Ringkasan tagihan Anda.'}
      />

      {invoices.length === 0 ? (
        <EmptyState
          dashed
          icon={<FileText size={26} />}
          title="Belum ada invoice"
          description="Buat invoice pertama Anda; ringkasan tagihan muncul di sini."
          action={<ButtonLink to={ROUTES.newInvoice} icon={<Plus size={16} />}>Buat Invoice Baru</ButtonLink>}
        />
      ) : (
        <>
          <InvoiceStats invoices={invoices} shownStatus={shownStatus} />

          <div className="mt-5 grid gap-4 sm:mt-8 sm:gap-6 lg:grid-cols-2">
            <Card padding="sm" className="sm:p-5">
              <CardHeader title="Perlu ditagih" description="Belum lunas, jatuh tempo terdekat lebih dulu." className="mb-3 px-1" />
              {toCollect.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-neutral-500">Semua invoice sudah lunas. 🎉</p>
              ) : (
                <ul className="-mx-1">
                  {toCollect.map(inv => (
                    <InvoiceRow key={inv.id} invoice={inv} today={today} meta={`jatuh tempo ${formatDate(inv.dueDate, inv.language)}`} />
                  ))}
                </ul>
              )}
            </Card>

            <Card padding="sm" className="sm:p-5">
              <CardHeader
                title="Invoice terbaru"
                className="mb-3 px-1"
                action={
                  <Link to={ROUTES.invoices} className="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline">
                    Lihat semua <ArrowRight size={14} aria-hidden />
                  </Link>
                }
              />
              <ul className="-mx-1">
                {recent.map(inv => (
                  <InvoiceRow key={inv.id} invoice={inv} today={today} meta={formatDate(inv.date, inv.language)} />
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;
