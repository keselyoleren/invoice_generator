import { describe, expect, it } from 'vitest';
import { outstandingByCurrency } from './outstanding';
import type { Invoice } from '../types/invoice';

const inv = (o: Partial<Invoice> & { id: string }): Invoice =>
  ({ status: 'sent', total: 0, currency: 'idr', ...o }) as Invoice;

describe('outstandingByCurrency', () => {
  it('keeps currencies separate and skips paid invoices', () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'a', total: 1_000_000 }),
        inv({ id: 'b', total: 500, currency: 'usd' }),
        inv({ id: 'c', total: 9, status: 'paid' }),
      ])
    ).toEqual({ idr: 1_000_000, usd: 500 });
  });

  it('counts the balance of a DP invoice without settlement', () => {
    expect(outstandingByCurrency([inv({ id: 'd', status: 'partially_paid', total: 1000, balanceDue: 600 })])).toEqual({ idr: 600 });
  });

  it('owes nothing once the settlement invoice is paid', () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'd', status: 'partially_paid', total: 1000, balanceDue: 600 }),
        inv({ id: 'p', status: 'paid', invoiceType: 'pelunasan', parentInvoiceId: 'd', total: 1000 }),
      ])
    ).toEqual({});
  });

  it("counts an unpaid settlement as the parent's balance, once", () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'd', status: 'partially_paid', total: 1000, balanceDue: 600 }),
        inv({ id: 'p', invoiceType: 'pelunasan', parentInvoiceId: 'd', total: 1000 }),
      ])
    ).toEqual({ idr: 600 });
  });

  it('skips drafts and void invoices', () => {
    expect(
      outstandingByCurrency([inv({ id: 'f', total: 7, status: 'draft' }), inv({ id: 'g', total: 8, status: 'void' })])
    ).toEqual({});
  });

  it('includes overdue invoices and reads status names of earlier versions', () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'h', total: 100, dueDate: '2020-01-01' }),
        inv({ id: 'i', total: 1000, balanceDue: 400, status: 'Dp' as Invoice['status'] }),
        inv({ id: 'j', total: 9, status: 'Lunas' as Invoice['status'] }),
      ])
    ).toEqual({ idr: 500 });
  });

  it('treats legacy invoices without currency as IDR', () => {
    expect(outstandingByCurrency([inv({ id: 'e', total: 5, currency: undefined as unknown as 'idr' })])).toEqual({ idr: 5 });
  });
});
