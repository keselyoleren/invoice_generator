import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, FileText, Plus, Receipt, TrendingUp } from 'lucide-react';
import { useInvoices } from '../context/InvoiceContext';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import MonthlyChart from '../components/charts/MonthlyChart';
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader, PageSpinner, SegmentedControl, StatusBadge } from '../components/ui';
import { cn } from '../components/ui/cn';
import { displayStatus, isOpenStatus, normalizeStatus, todayIn } from '../../shared/invoiceStatus';
import { formatCurrency, formatDate } from '../utils/format';
import { currenciesInUse, Currency, PeriodKey, PERIODS, summarize } from '../utils/dashboard';
import { ROUTES } from '../config/navigation';
import type { Invoice } from '../types/invoice';

const LIST_SIZE = 5;

interface KpiProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: React.ReactNode;
  tone?: 'default' | 'danger';
}

const Kpi = ({ icon, label, value, note, tone = 'default' }: KpiProps) => (
  <Card padding="sm" className="sm:p-5">
    <p className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
      <span aria-hidden="true" className={cn('inline-flex', tone === 'danger' ? 'text-danger-600' : 'text-neutral-400')}>{icon}</span>
      {label}
    </p>
    <p className={cn('mt-1.5 truncate text-lg font-bold sm:text-2xl', tone === 'danger' ? 'text-danger-700' : 'text-neutral-900')}>{value}</p>
    <p className="mt-0.5 truncate text-xs text-neutral-500">{note}</p>
  </Card>
);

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
  const [period, setPeriod] = useState<PeriodKey>('year');
  const currencies = useMemo(() => currenciesInUse(invoices), [invoices]);
  const [chosenCurrency, setCurrency] = useState<Currency | null>(null);
  const currency: Currency = chosenCurrency && currencies.includes(chosenCurrency) ? chosenCurrency : currencies[0] ?? 'idr';

  const summary = useMemo(() => summarize(invoices, currency, period, today), [invoices, currency, period, today]);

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
  const money = (amount: number) => formatCurrency(amount, currency);
  const periodLabel = PERIODS.find(p => p.key === period)!.label.toLowerCase();
  const receivedShare = summary.billed > 0 ? Math.round((summary.received / summary.billed) * 100) : null;
  const topMax = summary.topCustomers[0]?.billed ?? 0;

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
          <div className="mb-4 flex flex-wrap items-center gap-2 sm:mb-6">
            <div className="-mx-3 max-w-full overflow-x-auto px-3 sm:mx-0 sm:px-0">
              <SegmentedControl size="sm" label="Periode" value={period} onChange={setPeriod} options={PERIODS.map(p => ({ value: p.key, label: p.label }))} />
            </div>
            {currencies.length > 1 && (
              <SegmentedControl
                size="sm"
                label="Mata uang"
                value={currency}
                onChange={setCurrency}
                options={currencies.map(c => ({ value: c, label: c.toUpperCase() }))}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4" data-testid="kpis">
            <Kpi icon={<Receipt size={14} />} label="Ditagih" value={money(summary.billed)} note={periodLabel} />
            <Kpi
              icon={<CheckCircle2 size={14} />}
              label="Diterima"
              value={money(summary.received)}
              note={receivedShare === null ? periodLabel : `${receivedShare}% dari yang ditagih`}
            />
            <Kpi
              icon={<TrendingUp size={14} />}
              label="Belum dibayar"
              value={money(summary.outstanding)}
              note={`${summary.outstandingCount} invoice · per hari ini`}
            />
            <Kpi
              icon={<AlertCircle size={14} />}
              label="Jatuh tempo"
              value={money(summary.overdue)}
              note={summary.overdueCount ? `${summary.overdueCount} invoice lewat jatuh tempo` : 'Tidak ada yang terlambat'}
              tone={summary.overdueCount ? 'danger' : 'default'}
            />
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            Diterima dihitung dari invoice berstatus DP dan lunas, pada tanggal invoice.
          </p>

          <div className="mt-5 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-3">
            <Card padding="sm" className="min-w-0 sm:p-5 lg:col-span-2">
              <CardHeader title="Pendapatan per bulan" description={`Dalam ${currency.toUpperCase()}.`} className="mb-3 px-1" />
              <MonthlyChart months={summary.months} currency={currency} />
            </Card>

            <Card padding="sm" className="sm:p-5">
              <CardHeader title="Pelanggan teratas" description={`Menurut nilai tagihan, ${periodLabel}.`} className="mb-3 px-1" />
              {summary.topCustomers.length === 0 ? (
                <p className="px-1 py-6 text-center text-sm text-neutral-500">Belum ada tagihan pada periode ini.</p>
              ) : (
                <ol className="space-y-3 px-1">
                  {summary.topCustomers.map(c => (
                    <li key={c.name}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-neutral-800">{c.name}</span>
                        <span className="shrink-0 font-semibold text-neutral-900">{money(c.billed)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-neutral-100" aria-hidden="true">
                          <div className="h-1.5 rounded-full bg-primary-600" style={{ width: `${topMax ? Math.max((c.billed / topMax) * 100, 2) : 0}%` }} />
                        </div>
                        <span className="shrink-0 text-xs text-neutral-500">{c.invoices} invoice</span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-2">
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
