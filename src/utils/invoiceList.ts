import type { DisplayStatus, Invoice } from '../types/invoice';
import { periodStart, type PeriodKey } from './dashboard';

export type StatusFilter = 'all' | DisplayStatus;
export type SortKey = 'number' | 'customer' | 'date' | 'dueDate' | 'amount';
export interface Sort {
  key: SortKey;
  dir: 'asc' | 'desc';
}

export interface ListFilter {
  search: string;
  status: StatusFilter;
  period: PeriodKey;
}

/** Invoices matching the search (number or customer), status and period (by invoice date). */
export const filterInvoices = (
  invoices: Invoice[],
  { search, status, period }: ListFilter,
  shownStatus: (inv: Invoice) => DisplayStatus,
  today: string
) => {
  const keyword = search.trim().toLowerCase();
  const start = periodStart(period, today);
  return invoices.filter(inv => {
    if (status !== 'all' && shownStatus(inv) !== status) return false;
    if (start && (!inv.date || inv.date < start || inv.date > today)) return false;
    if (!keyword) return true;
    return inv.invoiceNumber.toLowerCase().includes(keyword) || (inv.customer?.name ?? '').toLowerCase().includes(keyword);
  });
};

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });

const compare: Record<SortKey, (a: Invoice, b: Invoice) => number> = {
  number: (a, b) => collator.compare(a.invoiceNumber, b.invoiceNumber),
  customer: (a, b) => collator.compare(a.customer?.name ?? '', b.customer?.name ?? ''),
  date: (a, b) => (a.date || '').localeCompare(b.date || ''),
  dueDate: (a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''),
  amount: (a, b) => (a.total || 0) - (b.total || 0),
};

/** Sorted copy; ties keep the newest created first. */
export const sortInvoices = (invoices: Invoice[], { key, dir }: Sort) => {
  const sign = dir === 'asc' ? 1 : -1;
  return [...invoices].sort((a, b) => sign * compare[key](a, b) || (b.createdAt || '').localeCompare(a.createdAt || ''));
};

/** Next sort when a column header is clicked: toggle the direction, or start a new column. */
export const nextSort = (current: Sort, key: SortKey): Sort =>
  current.key === key
    ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
    : { key, dir: key === 'number' || key === 'customer' ? 'asc' : 'desc' };
