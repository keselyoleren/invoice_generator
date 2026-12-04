import { describe, expect, it } from 'vitest';
import type { Invoice, InvoiceFormData } from '../types/invoice';
import { invoiceBalance, invoicePaid, markPaidPayment, paymentMethodLabel, paymentsOnSave } from './payments';

const form = (extra: Partial<InvoiceFormData> = {}): InvoiceFormData =>
  ({
    invoiceNumber: 'INV-9',
    date: '2026-12-04',
    dueDate: '2026-12-18',
    customer: { name: 'C', email: '', address: '' },
    business: { name: 'B', email: '', address: '' },
    items: [{ id: 'a', description: 'X', quantity: 1, price: 1000 }],
    status: 'sent',
    currency: 'idr',
    language: 'id',
    ...extra,
  }) as InvoiceFormData;

const dpInvoice = (extra: Partial<Invoice> = {}): Invoice =>
  ({ id: 'dp1', total: 1000, status: 'partially_paid', amountPaid: 400, ...extra }) as Invoice;

describe('payments on save', () => {
  it('records nothing for a sent or draft invoice', () => {
    expect(paymentsOnSave(form(), undefined, undefined)).toEqual({ own: [], parent: null });
    expect(paymentsOnSave(form({ status: 'draft' }), undefined, undefined)).toEqual({ own: [], parent: null });
  });

  it('records the down payment of a new DP invoice', () => {
    const r = paymentsOnSave(form({ status: 'partially_paid', downPaymentMode: 'percentage', downPaymentPercentage: 40 }), undefined, undefined);
    expect(r.own).toEqual([{ amount: 400, date: '2026-12-04', method: 'other', source: 'down_payment' }]);
  });

  it('records the total of an invoice created as paid', () => {
    expect(paymentsOnSave(form({ status: 'paid' }), undefined, undefined).own).toMatchObject([{ amount: 1000, source: 'mark_paid' }]);
  });

  it('records only what is new when an invoice is edited', () => {
    const previous = dpInvoice({ id: 'x', amountPaid: 400 });
    const dp = (amount: number) => form({ status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: amount });
    expect(paymentsOnSave(dp(400), previous, undefined).own).toEqual([]);
    expect(paymentsOnSave(dp(500), previous, undefined).own).toMatchObject([{ amount: 100, source: 'down_payment' }]);
    expect(paymentsOnSave(dp(300), previous, undefined).own).toEqual([]);
    expect(paymentsOnSave(form({ status: 'paid' }), previous, undefined).own).toMatchObject([{ amount: 600, source: 'mark_paid' }]);
    expect(paymentsOnSave(form({ status: 'sent' }), previous, undefined).own).toEqual([]);
  });

  it('turns a down payment of an earlier version into a payment when the invoice is saved', () => {
    const previous = dpInvoice({ id: 'x', amountPaid: undefined, downPaymentAmount: 250, date: '2026-11-01' });
    const r = paymentsOnSave(form({ status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 250 }), previous, undefined);
    expect(r.own).toEqual([{ amount: 250, date: '2026-11-01', method: 'other', source: 'down_payment' }]);
  });

  it('records the balance of the DP invoice when its settlement invoice is saved as paid', () => {
    const r = paymentsOnSave(form({ status: 'paid', invoiceType: 'pelunasan', parentInvoiceId: 'dp1' }), undefined, dpInvoice());
    expect(r.own).toEqual([]);
    expect(r.parent).toEqual({
      invoiceId: 'dp1',
      input: { amount: 600, date: '2026-12-04', method: 'other', source: 'settlement', note: 'Pelunasan #INV-9' },
    });
    // A DP of an earlier version counts as paid too.
    const old = dpInvoice({ amountPaid: undefined, downPaymentAmount: 250 });
    expect(paymentsOnSave(form({ status: 'paid', invoiceType: 'pelunasan' }), undefined, old).parent?.input.amount).toBe(750);
    expect(paymentsOnSave(form({ status: 'paid', invoiceType: 'pelunasan' }), undefined, dpInvoice({ amountPaid: 1000 })).parent).toBeNull();
    // Not yet paid, or already paid before: nothing for the DP invoice now.
    expect(paymentsOnSave(form({ status: 'sent', invoiceType: 'pelunasan' }), undefined, dpInvoice()).parent).toBeNull();
    const settled = { ...dpInvoice(), id: 'pl', status: 'paid' } as Invoice;
    expect(paymentsOnSave(form({ status: 'paid', invoiceType: 'pelunasan' }), settled, dpInvoice()).parent).toBeNull();
  });

  it('marks paid with what is left', () => {
    expect(markPaidPayment(dpInvoice(), '2026-12-05')).toEqual({
      amount: 600,
      date: '2026-12-05',
      method: 'other',
      source: 'mark_paid',
      note: 'Ditandai lunas',
    });
    expect(markPaidPayment(dpInvoice({ amountPaid: 1000 }), '2026-12-05')).toBeNull();
  });

  it('reads what was paid and what is left', () => {
    expect(invoicePaid(dpInvoice({ downPaymentAmount: 100 }))).toBe(500);
    expect(invoiceBalance(dpInvoice())).toBe(600);
    expect(paymentMethodLabel('cash')).toBe('Tunai');
    expect(paymentMethodLabel('transfer', 'en')).toBe('Bank transfer');
  });
});
