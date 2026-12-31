import { v4 as uuidv4 } from 'uuid';
import type { Invoice, InvoiceFormData } from '../types/invoice';
import type { CustomerRecord } from '../types/customer';
import { formatCurrency } from './format';
import { invoiceCustomerFrom } from './customers';
import { invoicePaid } from './payments';

/** What a new invoice can start from, passed as router state to /invoices/new. */
export interface NewInvoiceState {
  /** A DP invoice to settle. */
  parentInvoice?: Invoice;
  /** An invoice to copy. */
  duplicateOf?: Invoice;
  /** A customer to bill. */
  customerId?: string;
}

/** Settlement (pelunasan) of a DP invoice: same customer and items, marked paid. */
export const settlementOf = (parent: Invoice): Partial<InvoiceFormData> => {
  const dp = formatCurrency(invoicePaid(parent), parent.currency);
  const note =
    parent.language === 'en'
      ? `Settlement for invoice #${parent.invoiceNumber}. DP already paid: ${dp}.`
      : `Pelunasan untuk invoice #${parent.invoiceNumber}. DP yang sudah dibayar: ${dp}.`;
  return {
    invoiceNumber: `${parent.invoiceNumber}-PL`,
    customer: parent.customer,
    customerId: parent.customerId,
    business: parent.business,
    items: parent.items.map(it => ({ ...it })),
    notes: `${note}\n\n${parent.notes || ''}`.trim(),
    terms: parent.terms || '',
    status: 'paid',
    currency: parent.currency,
    language: parent.language,
    invoiceType: 'pelunasan',
    parentInvoiceId: parent.id,
    parentInvoiceNumber: parent.invoiceNumber,
    downPaymentMode: 'percentage',
    downPaymentPercentage: 0,
    downPaymentAmount: 0,
  };
};

/**
 * A copy of an invoice as a new one: same customer, items, notes and language;
 * a new number and today's dates (from the workspace defaults), not paid yet.
 */
export const duplicateOf = (source: Invoice): Partial<InvoiceFormData> => ({
  customer: { ...source.customer },
  customerId: source.customerId,
  items: source.items.map(it => ({ ...it, id: uuidv4() })),
  notes: source.notes ?? '',
  terms: source.terms ?? '',
  currency: source.currency,
  language: source.language,
  status: 'sent',
  invoiceType: 'full',
});

export const forCustomer = (customer: CustomerRecord): Partial<InvoiceFormData> => ({
  customer: invoiceCustomerFrom(customer),
  customerId: customer.id,
});

/** Where the form keeps unsaved input for this start, so different starts don't mix. */
export const draftKeyFor = (state: NewInvoiceState | null | undefined) =>
  state?.parentInvoice
    ? `settle:${state.parentInvoice.id}`
    : state?.duplicateOf
      ? `copy:${state.duplicateOf.id}`
      : state?.customerId
        ? `customer:${state.customerId}`
        : 'new';
