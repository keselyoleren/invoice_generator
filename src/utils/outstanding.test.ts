import { describe, expect, it } from 'vitest';
import { outstandingByCurrency } from './outstanding';
import type { Invoice } from '../types/invoice';

const inv = (o: Partial<Invoice> & { id: string }): Invoice =>
  ({ status: 'Belum Terbayar', total: 0, currency: 'idr', ...o }) as Invoice;

describe('outstandingByCurrency', () => {
  it('keeps currencies separate and skips paid invoices', () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'a', total: 1_000_000 }),
        inv({ id: 'b', total: 500, currency: 'usd' }),
        inv({ id: 'c', total: 9, status: 'Lunas' }),
      ])
    ).toEqual({ idr: 1_000_000, usd: 500 });
  });

  it('counts the balance of a DP invoice without settlement', () => {
    expect(outstandingByCurrency([inv({ id: 'd', status: 'Dp', total: 1000, balanceDue: 600 })])).toEqual({ idr: 600 });
  });

  it('owes nothing once the settlement invoice is paid', () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'd', status: 'Dp', total: 1000, balanceDue: 600 }),
        inv({ id: 'p', status: 'Lunas', invoiceType: 'pelunasan', parentInvoiceId: 'd', total: 1000 }),
      ])
    ).toEqual({});
  });

  it("counts an unpaid settlement as the parent's balance, once", () => {
    expect(
      outstandingByCurrency([
        inv({ id: 'd', status: 'Dp', total: 1000, balanceDue: 600 }),
        inv({ id: 'p', invoiceType: 'pelunasan', parentInvoiceId: 'd', total: 1000 }),
      ])
    ).toEqual({ idr: 600 });
  });

  it('treats legacy invoices without currency as IDR', () => {
    expect(outstandingByCurrency([inv({ id: 'e', total: 5, currency: undefined as unknown as 'idr' })])).toEqual({ idr: 5 });
  });
});
