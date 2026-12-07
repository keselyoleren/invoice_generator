import { displayStatus, normalizeStatus, type DisplayStatus } from '../../shared/invoiceStatus';
import type { BankAccount, Invoice } from '../types/invoice';
import type { InvoiceLabels } from './invoiceLabels';
import { usableBankAccounts } from './organization';
import { invoicePaid } from './payments';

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
  /**
   * Part of the total was received (recorded payments, or a down payment of an
   * earlier version): show it and the balance under the total.
   */
  downPayment: { amount: number; percentage: number; label: 'downPaymentReceived' | 'amountPaid' } | null;
  /** Settlement (pelunasan) of the DP invoice with this number. */
  settles: string | null;
  /** Where to pay; empty when nothing is left to pay or the invoice has no details. */
  accounts: BankAccount[];
  qris: string;
  /** Payment details come from the business, so the notes are only notes. */
  structuredPayment: boolean;
  /**
   * The rubber stamp across the document (F4-03): LUNAS once paid, DP or
   * partly paid once something was received; none otherwise.
   */
  paymentStamp: keyof Pick<InvoiceLabels, 'stampPaid' | 'stampDeposit' | 'stampPartial'> | null;
  /** Who signs (F4-03): shown when the business has a signature, stamp or signer; else null. */
  signoff: { signature: string; stamp: string; name: string; title: string } | null;
}

export const documentSummary = (invoice: Invoice, today: string): DocumentSummary => {
  const status = displayStatus(invoice, today);
  const stored = normalizeStatus(invoice.status);
  const total = invoice.total ?? 0;
  const settles = invoice.invoiceType === 'pelunasan' ? invoice.parentInvoiceNumber || '' : null;
  const received = invoicePaid(invoice);
  const recorded = (invoice.amountPaid ?? 0) > 0;
  const downPayment =
    stored !== 'paid' && stored !== 'void' && received > 0 && received < total
      ? {
          amount: received,
          percentage: recorded ? Math.round((received / total) * 1000) / 10 : invoice.downPaymentPercentage ?? 0,
          label: recorded ? ('amountPaid' as const) : ('downPaymentReceived' as const),
        }
      : null;

  const headline: DocumentSummary['headline'] =
    status === 'paid' ? 'paidInFull' : status === 'void' ? 'voided' : downPayment ? 'balanceDue' : 'amountDue';
  const amount = downPayment && headline === 'balanceDue' ? (invoice.balanceDue ?? Math.max(total - received, 0)) : total;

  const open = status !== 'paid' && status !== 'void';
  const accounts = open ? usableBankAccounts(invoice.business?.bankAccounts) : [];
  const qris = open ? invoice.business?.qris || '' : '';

  const paymentStamp: DocumentSummary['paymentStamp'] =
    stored === 'paid' ? 'stampPaid' : downPayment ? (invoice.invoiceType === 'dp' || !recorded ? 'stampDeposit' : 'stampPartial') : null;

  const b = invoice.business ?? ({} as Invoice['business']);
  const signoffParts = {
    signature: b.signature || '',
    stamp: b.stamp || '',
    name: (b.signerName || '').trim(),
    title: (b.signerTitle || '').trim(),
  };
  const signoff = signoffParts.signature || signoffParts.stamp || signoffParts.name ? signoffParts : null;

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
    paymentStamp,
    signoff,
  };
};
