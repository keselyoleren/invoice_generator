import { describe, expect, it } from 'vitest';
import type { Invoice } from '../types/invoice';
import { filterInvoices, nextSort, sortInvoices } from './invoiceList';
import { displayStatus } from '../../shared/invoiceStatus';

const inv = (id: string, extra: Partial<Invoice> = {}) =>
  ({ id, invoiceNumber: id, date: '2026-11-01', dueDate: '2026-12-31', customer: { name: 'Toko' }, status: 'sent', total: 1, createdAt: id, ...extra }) as Invoice;
const TODAY = '2026-12-04';
const shown = (i: Invoice) => displayStatus(i, TODAY);

describe('invoice list helpers', () => {
  it('filters by number or customer, status and period', () => {
    const list = [
      inv('INV-1', { customer: { name: 'Warung Rina', email: '', address: '' } }),
      inv('INV-2', { date: '2025-01-01' }),
      inv('INV-3', { dueDate: '2026-12-01' }),
    ];
    expect(filterInvoices(list, { search: 'rina', status: 'all', period: 'all' }, shown, TODAY).map(i => i.id)).toEqual(['INV-1']);
    expect(filterInvoices(list, { search: '', status: 'overdue', period: 'all' }, shown, TODAY).map(i => i.id)).toEqual(['INV-3']);
    expect(filterInvoices(list, { search: '', status: 'all', period: 'year' }, shown, TODAY).map(i => i.id)).toEqual(['INV-1', 'INV-3']);
  });

  it('sorts numbers naturally and amounts numerically', () => {
    const list = [inv('INV-10', { total: 5 }), inv('INV-9', { total: 50 }), inv('INV-100', { total: 7 })];
    expect(sortInvoices(list, { key: 'number', dir: 'asc' }).map(i => i.id)).toEqual(['INV-9', 'INV-10', 'INV-100']);
    expect(sortInvoices(list, { key: 'amount', dir: 'desc' }).map(i => i.total)).toEqual([50, 7, 5]);
  });

  it('toggles direction on the same column, picks a sensible one on a new column', () => {
    expect(nextSort({ key: 'date', dir: 'desc' }, 'date')).toEqual({ key: 'date', dir: 'asc' });
    expect(nextSort({ key: 'date', dir: 'desc' }, 'customer')).toEqual({ key: 'customer', dir: 'asc' });
    expect(nextSort({ key: 'number', dir: 'asc' }, 'amount')).toEqual({ key: 'amount', dir: 'desc' });
  });
});
