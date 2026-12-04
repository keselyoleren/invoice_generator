import { describe, expect, it } from 'vitest';
import type { Invoice } from '../types/invoice';
import { draftKeyFor, duplicateOf, settlementOf } from './invoicePrefill';

const source = {
  id: 'a', invoiceNumber: 'INV-7', date: '2026-01-01', dueDate: '2026-01-15', status: 'partially_paid', total: 100,
  downPaymentAmount: 40, currency: 'idr', language: 'id', notes: 'n', terms: 't', customerId: 'c1',
  customer: { name: 'Toko', email: '', address: '' }, business: { name: 'B', email: '', address: '' },
  items: [{ id: 'i1', description: 'Mug', quantity: 2, price: 50 }], createdAt: 'x',
} as Invoice;

describe('invoice prefill', () => {
  it('copies an invoice with new item ids and no number, dates or payment', () => {
    const copy = duplicateOf(source);
    expect(copy).not.toHaveProperty('invoiceNumber');
    expect(copy).not.toHaveProperty('date');
    expect(copy.status).toBe('sent');
    expect(copy.customerId).toBe('c1');
    expect(copy.items?.[0]).toMatchObject({ description: 'Mug', quantity: 2, price: 50 });
    expect(copy.items?.[0].id).not.toBe('i1');
  });

  it('settles a DP invoice as paid, linked to it', () => {
    expect(settlementOf(source)).toMatchObject({ invoiceType: 'pelunasan', parentInvoiceId: 'a', status: 'paid', invoiceNumber: 'INV-7-PL' });
  });

  it('keeps drafts of different starts apart', () => {
    expect(draftKeyFor(null)).toBe('new');
    expect(draftKeyFor({ duplicateOf: source })).toBe('copy:a');
    expect(draftKeyFor({ parentInvoice: source })).toBe('settle:a');
    expect(draftKeyFor({ customerId: 'c1' })).toBe('customer:c1');
  });
});
