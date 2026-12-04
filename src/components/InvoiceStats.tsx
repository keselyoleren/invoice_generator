import { ReactNode, useMemo } from 'react';
import { AlertCircle, Receipt, TrendingUp, Wallet } from 'lucide-react';
import type { DisplayStatus, Invoice } from '../types/invoice';
import { normalizeStatus } from '../../shared/invoiceStatus';
import { outstandingByCurrency } from '../utils/outstanding';
import { formatCurrency } from '../utils/format';
import { cn } from './ui/cn';

interface InvoiceStatsProps {
  invoices: Invoice[];
  /** Status as shown today (overdue derived from the due date). */
  shownStatus: (invoice: Invoice) => DisplayStatus;
}

const Stat = ({ icon, label, tone, className, children }: { icon: ReactNode; label: string; tone: string; className?: string; children: ReactNode }) => (
  <div className={cn('rounded-2xl border p-3 shadow-sm sm:p-5', className ?? 'border-neutral-100 bg-white')}>
    <p className={cn('flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider sm:gap-2 sm:text-xs', tone)}>
      <span aria-hidden="true" className="inline-flex">{icon}</span> {label}
    </p>
    <div className="mt-1.5 sm:mt-2">{children}</div>
  </div>
);

/** Count of invoices, overdue and open DP invoices, and outstanding per currency. */
const InvoiceStats = ({ invoices, shownStatus }: InvoiceStatsProps) => {
  const stats = useMemo(() => {
    const outstanding = outstandingByCurrency(invoices);
    return {
      total: invoices.length,
      overdue: invoices.filter(i => shownStatus(i) === 'overdue').length,
      dp: invoices.filter(i => normalizeStatus(i.status) === 'partially_paid').length,
      outstanding: (['idr', 'usd'] as const).filter(c => outstanding[c]).map(c => [c, outstanding[c] as number] as const),
    };
  }, [invoices, shownStatus]);

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4" data-testid="invoice-stats">
      <Stat icon={<Receipt size={12} />} label="Total invoice" tone="text-neutral-500">
        <p className="text-xl font-bold text-neutral-900 sm:text-2xl">{stats.total}</p>
      </Stat>
      <Stat icon={<AlertCircle size={12} />} label="Jatuh tempo" tone="text-danger-600">
        <p className={cn('text-xl font-bold sm:text-2xl', stats.overdue ? 'text-danger-700' : 'text-neutral-900')} data-testid="stat-overdue">
          {stats.overdue}
        </p>
      </Stat>
      <Stat icon={<Wallet size={12} />} label="DP aktif" tone="text-primary-700">
        <p className="text-xl font-bold text-neutral-900 sm:text-2xl">{stats.dp}</p>
      </Stat>
      <Stat icon={<TrendingUp size={12} />} label="Outstanding" tone="text-warning-700" className="border-warning-100 bg-warning-50">
        {stats.outstanding.length === 0 ? (
          <p className="truncate text-sm font-bold text-warning-900 sm:text-xl">{formatCurrency(0, 'idr')}</p>
        ) : (
          <div className="space-y-0.5">
            {stats.outstanding.map(([currency, amount]) => (
              <p key={currency} className={cn('truncate font-bold text-warning-900', stats.outstanding.length > 1 ? 'text-xs sm:text-base' : 'text-sm sm:text-xl')}>
                {formatCurrency(amount, currency)}
              </p>
            ))}
          </div>
        )}
      </Stat>
    </div>
  );
};

export default InvoiceStats;
