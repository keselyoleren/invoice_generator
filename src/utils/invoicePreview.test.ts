import { describe, expect, it } from 'vitest';
import { previewInvoice } from './invoicePreview';
import type { InvoiceFormData } from '../types/invoice';

const data = {
  invoiceNumber: '',
  status: 'partially_paid',
  downPaymentMode: 'percentage',
  downPaymentPercentage: 50,
  items: [{ id: 'a', description: 'Desain', quantity: 2, price: 1000, tax: 10 }],
} as unknown as InvoiceFormData;

describe('previewInvoice', () => {
  it('computes totals from the form values', () => {
    const inv = previewInvoice(data, null);
    expect(inv).toMatchObject({ subtotal: 2000, taxTotal: 200, total: 2200, downPaymentAmount: 1100, balanceDue: 1100 });
    expect(inv.invoiceNumber).toBe('Nomor otomatis');
  });

  it('keeps the saved number until one is typed', () => {
    const saved = { id: 'x', invoiceNumber: 'INV-9', createdAt: 't' } as never;
    expect(previewInvoice(data, saved)).toMatchObject({ id: 'x', invoiceNumber: 'INV-9' });
    expect(previewInvoice({ ...data, invoiceNumber: 'INV-10' }, saved).invoiceNumber).toBe('INV-10');
  });
});
