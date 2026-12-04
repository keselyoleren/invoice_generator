import type { Invoice } from '../types/invoice';
import { displayStatus, normalizeStatus } from '../../shared/invoiceStatus';
import { owedAmounts } from './outstanding';
import { invoicePaid } from './payments';

export type Currency = Invoice['currency'];
export type PeriodKey = 'month' | 'quarter' | 'year' | '12m' | 'all';

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'month', label: 'Bulan ini' },
  { key: 'quarter', label: '3 bulan' },
  { key: 'year', label: 'Tahun ini' },
  { key: '12m', label: '12 bulan' },
  { key: 'all', label: 'Semua' },
];

/** Months the chart shows at least, so a short period still has context. */
const MIN_CHART_MONTHS = 6;
/** Months the chart shows at most ("Semua" over many years). */
const MAX_CHART_MONTHS = 24;

/** 'YYYY-MM' of a 'YYYY-MM-DD' date. */
const monthOf = (date: string) => date.slice(0, 7);

/** 'YYYY-MM' moved by `delta` months. */
export const addMonths = (month: string, delta: number): string => {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
};

/** "Des" or "Des 2026" for a 'YYYY-MM' month. */
export const monthLabel = (month: string, withYear = false) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', withYear ? { month: 'short', year: 'numeric' } : { month: 'short' });
};

/** First day (YYYY-MM-DD) of the period ending today; null for all time. */
export const periodStart = (period: PeriodKey, today: string): string | null => {
  const month = monthOf(today);
  switch (period) {
    case 'month':
      return `${month}-01`;
    case 'quarter':
      return `${addMonths(month, -2)}-01`;
    case 'year':
      return `${today.slice(0, 4)}-01-01`;
    case '12m':
      return `${addMonths(month, -11)}-01`;
    case 'all':
      return null;
  }
};

const inPeriod = (date: string | undefined, start: string | null, today: string) =>
  !!date && (start === null || date >= start) && date <= today;

const isSettlement = (inv: Invoice) => inv.invoiceType === 'pelunasan';

/**
 * What an invoice bills. A settlement invoice repeats its DP invoice's items,
 * so it bills nothing of its own when that DP invoice is known: the amount was
 * billed once, by the DP invoice.
 */
const billedAmount = (inv: Invoice, byId: Map<string, Invoice>): number => {
  const status = normalizeStatus(inv.status);
  if (status === 'draft' || status === 'void') return 0;
  if (isSettlement(inv) && inv.parentInvoiceId && byId.has(inv.parentInvoiceId)) return 0;
  return inv.total || 0;
};

/**
 * What has been received through an invoice, dated by the invoice date:
 *
 * - a paid invoice: its total;
 * - a partially paid invoice: its recorded payments (F5-05), or the down
 *   payment of an earlier version;
 * - a paid settlement invoice: the balance its DP invoice still had, or
 *   nothing when that DP invoice was itself marked paid (already counted).
 */
const receivedAmount = (inv: Invoice, byId: Map<string, Invoice>): number => {
  const status = normalizeStatus(inv.status);
  if (status === 'partially_paid') return Math.min(invoicePaid(inv), inv.total || 0);
  if (status !== 'paid') return 0;
  const parent = isSettlement(inv) && inv.parentInvoiceId ? byId.get(inv.parentInvoiceId) : undefined;
  if (!parent) return inv.total || 0;
  if (normalizeStatus(parent.status) === 'paid') return 0;
  return parent.balanceDue ?? Math.max((parent.total || 0) - invoicePaid(parent), 0);
};

/** Currencies in use, the most used first (IDR wins a tie). */
export const currenciesInUse = (invoices: Invoice[]): Currency[] => {
  const count: Record<Currency, number> = { idr: 0, usd: 0 };
  for (const inv of invoices) {
    if (normalizeStatus(inv.status) === 'draft') continue;
    count[inv.currency === 'usd' ? 'usd' : 'idr'] += 1;
  }
  return (['idr', 'usd'] as const).filter(c => count[c] > 0).sort((a, b) => count[b] - count[a]);
};

export interface MonthTotals {
  /** 'YYYY-MM' */
  month: string;
  billed: number;
  received: number;
}

export interface CustomerTotal {
  name: string;
  billed: number;
  invoices: number;
}

export interface DashboardSummary {
  /** Billed and received within the period. */
  billed: number;
  received: number;
  /** Owed today, whatever the period. */
  outstanding: number;
  outstandingCount: number;
  overdue: number;
  overdueCount: number;
  months: MonthTotals[];
  topCustomers: CustomerTotal[];
}

const TOP_CUSTOMERS = 5;

/** Months from `first` to `last` ('YYYY-MM'), both included. */
const monthRange = (first: string, last: string): string[] => {
  const months: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m);
  return months;
};

/**
 * Dashboard figures for one currency. Billed, received, the monthly chart and
 * the top customers follow the period; outstanding and overdue are as of today.
 */
export const summarize = (invoices: Invoice[], currency: Currency, period: PeriodKey, today: string): DashboardSummary => {
  const byId = new Map(invoices.map(inv => [inv.id, inv]));
  const owed = owedAmounts(invoices);
  const mine = invoices.filter(inv => (inv.currency === 'usd' ? 'usd' : 'idr') === currency);
  const start = periodStart(period, today);

  const thisMonth = monthOf(today);
  let firstMonth = start ? monthOf(start) : thisMonth;
  if (period === 'all') {
    for (const inv of mine) if (inv.date && monthOf(inv.date) < firstMonth) firstMonth = monthOf(inv.date);
  }
  firstMonth = [firstMonth, addMonths(thisMonth, -(MIN_CHART_MONTHS - 1))].sort()[0];
  if (firstMonth < addMonths(thisMonth, -(MAX_CHART_MONTHS - 1))) firstMonth = addMonths(thisMonth, -(MAX_CHART_MONTHS - 1));
  const months = new Map(monthRange(firstMonth, thisMonth).map(m => [m, { month: m, billed: 0, received: 0 }]));

  const summary: DashboardSummary = {
    billed: 0,
    received: 0,
    outstanding: 0,
    outstandingCount: 0,
    overdue: 0,
    overdueCount: 0,
    months: [],
    topCustomers: [],
  };
  const customers = new Map<string, CustomerTotal>();

  for (const inv of mine) {
    const billed = billedAmount(inv, byId);
    const received = receivedAmount(inv, byId);
    const bucket = inv.date ? months.get(monthOf(inv.date)) : undefined;
    if (bucket && inv.date <= today) {
      bucket.billed += billed;
      bucket.received += received;
    }

    if (inPeriod(inv.date, start, today)) {
      summary.billed += billed;
      summary.received += received;
      const name = inv.customer?.name?.trim();
      if (billed > 0 && name) {
        const key = name.toLowerCase();
        const entry = customers.get(key) ?? { name, billed: 0, invoices: 0 };
        entry.billed += billed;
        entry.invoices += 1;
        customers.set(key, entry);
      }
    }

    const amountOwed = owed.get(inv.id) ?? 0;
    if (amountOwed > 0) {
      summary.outstanding += amountOwed;
      summary.outstandingCount += 1;
      if (displayStatus(inv, today) === 'overdue') {
        summary.overdue += amountOwed;
        summary.overdueCount += 1;
      }
    }
  }

  summary.months = [...months.values()];
  summary.topCustomers = [...customers.values()].sort((a, b) => b.billed - a.billed).slice(0, TOP_CUSTOMERS);
  return summary;
};
