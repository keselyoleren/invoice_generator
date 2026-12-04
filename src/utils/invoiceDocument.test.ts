import { describe, expect, it } from 'vitest';
import type { Invoice } from '../types/invoice';
import { documentSummary } from './invoiceDocument';

const bca = { bank: 'BCA', accountNumber: '123', accountName: 'Rina' };
const inv = (extra: Partial<Invoice> = {}): Invoice =>
  ({
    id: 'i',
    invoiceNumber: 'INV-1',
    date: '2026-12-01',
    dueDate: '2026-12-15',
    customer: { name: 'C', email: '', address: '' },
    business: { name: 'B', email: '', address: '', bankAccounts: [bca, { bank: '', accountNumber: '', accountName: '' }], qris: 'asset:o/q' },
    items: [],
    status: 'sent',
    subtotal: 1000,
    taxTotal: 0,
    total: 1000,
    balanceDue: 1000,
    currency: 'idr',
    language: 'id',
    createdAt: '',
    ...extra,
  }) as Invoice;

describe('documentSummary', () => {
  it('leads with the amount due and where to pay it', () => {
    expect(documentSummary(inv(), '2026-12-04')).toMatchObject({
      status: 'sent',
      headline: 'amountDue',
      amount: 1000,
      overdue: false,
      downPayment: null,
      settles: null,
      accounts: [bca],
      qris: 'asset:o/q',
      structuredPayment: true,
    });
  });

  it('flags an open invoice past its due date', () => {
    expect(documentSummary(inv(), '2026-12-16')).toMatchObject({ status: 'overdue', overdue: true, headline: 'amountDue' });
  });

  it('shows the balance after a down payment', () => {
    const s = documentSummary(
      inv({ status: 'partially_paid', downPaymentAmount: 250, downPaymentPercentage: 25, balanceDue: 750 }),
      '2026-12-04'
    );
    expect(s).toMatchObject({ headline: 'balanceDue', amount: 750, downPayment: { amount: 250, percentage: 25, label: 'downPaymentReceived' } });
  });

  it('shows what was paid in instalments and the balance', () => {
    const s = documentSummary(inv({ status: 'partially_paid', amountPaid: 600, balanceDue: 400 }), '2026-12-04');
    expect(s).toMatchObject({ headline: 'balanceDue', amount: 400, downPayment: { amount: 600, percentage: 60, label: 'amountPaid' } });
  });

  it('shows paid and settlement invoices as paid, without payment details', () => {
    expect(documentSummary(inv({ status: 'paid' }), '2026-12-20')).toMatchObject({
      headline: 'paidInFull',
      amount: 1000,
      overdue: false,
      accounts: [],
      qris: '',
    });
    expect(
      documentSummary(inv({ status: 'paid', invoiceType: 'pelunasan', parentInvoiceNumber: 'INV-0' }), '2026-12-04')
    ).toMatchObject({ headline: 'paidInFull', settles: 'INV-0' });
    expect(documentSummary(inv({ status: 'void' }), '2026-12-20')).toMatchObject({ headline: 'voided', overdue: false, accounts: [] });
  });

  it('keeps invoices from before structured payment details on their notes', () => {
    const s = documentSummary(inv({ business: { name: 'B', email: '', address: '' } }), '2026-12-04');
    expect(s).toMatchObject({ accounts: [], qris: '', structuredPayment: false });
  });
});
