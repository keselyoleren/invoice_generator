import { describe, expect, it } from 'vitest';
import type { Invoice } from '../types/invoice';
import { addMonths, currenciesInUse, periodStart, summarize } from './dashboard';

const invoice = (id: string, extra: Partial<Invoice> = {}): Invoice => ({
  id,
  invoiceNumber: id,
  date: '2026-11-10',
  dueDate: '2026-12-31',
  customer: { name: 'Toko Sinar', email: '', address: '' },
  business: { name: 'B', email: '', address: '' },
  items: [],
  status: 'sent',
  subtotal: 100,
  taxTotal: 0,
  total: 100,
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  ...extra,
});

const TODAY = '2026-12-04';

describe('periods', () => {
  it('moves months across years', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-03', -14)).toBe('2025-01');
  });

  it('starts each period on the right day', () => {
    expect(periodStart('month', TODAY)).toBe('2026-12-01');
    expect(periodStart('quarter', TODAY)).toBe('2026-10-01');
    expect(periodStart('year', TODAY)).toBe('2026-01-01');
    expect(periodStart('12m', TODAY)).toBe('2026-01-01');
    expect(periodStart('all', TODAY)).toBeNull();
  });
});

describe('summarize', () => {
  it('bills and receives a DP and its settlement once', () => {
    const invoices = [
      invoice('dp', { status: 'partially_paid', total: 1000, downPaymentAmount: 400, balanceDue: 600, date: '2026-10-05' }),
      invoice('pl', { status: 'paid', invoiceType: 'pelunasan', parentInvoiceId: 'dp', total: 1000, date: '2026-11-20' }),
    ];
    const s = summarize(invoices, 'idr', 'year', TODAY);
    expect(s.billed).toBe(1000);
    expect(s.received).toBe(1000);
    expect(s.outstanding).toBe(0);
    const byMonth = Object.fromEntries(s.months.map(m => [m.month, m]));
    expect(byMonth['2026-10']).toMatchObject({ billed: 1000, received: 400 });
    expect(byMonth['2026-11']).toMatchObject({ billed: 0, received: 600 });
  });

  it('does not count a settlement again when the DP invoice was marked paid', () => {
    const invoices = [
      invoice('dp', { status: 'paid', total: 1000, date: '2026-10-05' }),
      invoice('pl', { status: 'paid', invoiceType: 'pelunasan', parentInvoiceId: 'dp', total: 1000 }),
    ];
    expect(summarize(invoices, 'idr', 'year', TODAY).received).toBe(1000);
  });

  it('leaves drafts and void invoices out, and keeps currencies apart', () => {
    const invoices = [
      invoice('a', { total: 100 }),
      invoice('draft', { status: 'draft', total: 500 }),
      invoice('void', { status: 'void', total: 500 }),
      invoice('usd', { currency: 'usd', total: 7 }),
    ];
    expect(summarize(invoices, 'idr', 'all', TODAY).billed).toBe(100);
    expect(summarize(invoices, 'usd', 'all', TODAY).billed).toBe(7);
  });

  it('filters billed by period but keeps outstanding and overdue as of today', () => {
    const invoices = [
      invoice('old', { date: '2025-06-01', dueDate: '2025-07-01', total: 300 }),
      invoice('new', { date: '2026-12-02', dueDate: '2026-12-30', total: 200 }),
    ];
    const s = summarize(invoices, 'idr', 'month', TODAY);
    expect(s.billed).toBe(200);
    expect(s.outstanding).toBe(500);
    expect(s.outstandingCount).toBe(2);
    expect(s.overdue).toBe(300);
    expect(s.overdueCount).toBe(1);
  });

  it('charts at least six months and at most twenty-four', () => {
    expect(summarize([], 'idr', 'month', TODAY).months.map(m => m.month)).toEqual([
      '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ]);
    const old = [invoice('x', { date: '2020-01-15' })];
    const months = summarize(old, 'idr', 'all', TODAY).months;
    expect(months).toHaveLength(24);
    expect(months[0].month).toBe('2025-01');
  });

  it('ranks customers by billed amount, grouping names regardless of case', () => {
    const invoices = [
      invoice('1', { customer: { name: 'Toko Sinar', email: '', address: '' }, total: 100 }),
      invoice('2', { customer: { name: ' toko sinar ', email: '', address: '' }, total: 150 }),
      invoice('3', { customer: { name: 'Warung Rina', email: '', address: '' }, total: 200 }),
    ];
    expect(summarize(invoices, 'idr', 'all', TODAY).topCustomers).toEqual([
      { name: 'Toko Sinar', billed: 250, invoices: 2 },
      { name: 'Warung Rina', billed: 200, invoices: 1 },
    ]);
  });

  it('orders currencies by use', () => {
    expect(currenciesInUse([invoice('a', { currency: 'usd' }), invoice('b', { currency: 'usd' }), invoice('c')])).toEqual(['usd', 'idr']);
    expect(currenciesInUse([invoice('d', { status: 'draft', currency: 'usd' })])).toEqual([]);
  });
});
