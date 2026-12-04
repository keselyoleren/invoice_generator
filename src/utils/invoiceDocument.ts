import { displayStatus, normalizeStatus, type DisplayStatus } from '../../shared/invoiceStatus';
import type { BankAccount, Invoice } from '../types/invoice';
import type { InvoiceLabels } from './invoiceLabels';
import { usableBankAccounts } from './organization';

/**
 * What the invoice document puts first (F4-02), shared by the on-screen
 * preview and the PDF so both say the same thing.
 */
export interface DocumentSummary {
  status: DisplayStatus;
  /** Label of the headline amount. */
  headline: keyof Pick<InvoiceLabels, 'amountDue' | 'balanceDue' | 'paidInFull' | 'voided'>;
  /** The headline amount: what is still to pay, or what was paid. */
  amount: number;
  overdue: boolean;
  /** A down payment was received: show it and the balance under the total. */
  downPayment: { amount: number; percentage: number } | null;
  /** Settlement (pelunasan) of the DP invoice with this number. */
  settles: string | null;
  /** Where to pay; empty when nothing is left to pay or the invoice has no details. */
  accounts: BankAccount[];
  qris: string;
  /** Payment details come from the business, so the notes are only notes. */
  structuredPayment: boolean;
}

export const documentSummary = (invoice: Invoice, today: string): DocumentSummary => {
  const status = displayStatus(invoice, today);
  const stored = normalizeStatus(invoice.status);
  const total = invoice.total ?? 0;
  const settles = invoice.invoiceType === 'pelunasan' ? invoice.parentInvoiceNumber || '' : null;
  const dpAmount = invoice.downPaymentAmount ?? 0;
  const downPayment =
    stored === 'partially_paid' && dpAmount > 0 ? { amount: dpAmount, percentage: invoice.downPaymentPercentage ?? 0 } : null;

  const headline: DocumentSummary['headline'] =
    status === 'paid' ? 'paidInFull' : status === 'void' ? 'voided' : downPayment ? 'balanceDue' : 'amountDue';
  const amount = downPayment && headline === 'balanceDue' ? (invoice.balanceDue ?? Math.max(total - dpAmount, 0)) : total;

  const open = status !== 'paid' && status !== 'void';
  const accounts = open ? usableBankAccounts(invoice.business?.bankAccounts) : [];
  const qris = open ? invoice.business?.qris || '' : '';

  return {
    status,
    headline,
    amount,
    overdue: status === 'overdue',
    downPayment,
    settles,
    accounts,
    qris,
    structuredPayment: Array.isArray(invoice.business?.bankAccounts) || 'qris' in (invoice.business ?? {}),
  };
};
