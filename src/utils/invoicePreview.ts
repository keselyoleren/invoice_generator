import { calculateTotals } from '../../shared/invoiceTotals';
import type { Invoice, InvoiceFormData } from '../types/invoice';

/**
 * The invoice as it would look if saved now, for the live preview: the form's
 * values with their totals, on top of the saved invoice when there is one.
 */
export const previewInvoice = (data: InvoiceFormData, saved: Invoice | null): Invoice =>
  ({
    ...(saved ?? {}),
    ...data,
    ...calculateTotals(data),
    id: saved?.id ?? 'preview',
    invoiceNumber: data.invoiceNumber?.trim() || saved?.invoiceNumber || 'Nomor otomatis',
    createdAt: saved?.createdAt ?? '',
  }) as Invoice;
