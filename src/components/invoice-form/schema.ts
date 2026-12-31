import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import type { Business, InvoiceFormData, InvoiceItem } from '../../types/invoice';
import { INVOICE_STATUSES, normalizeStatus } from '../../../shared/invoiceStatus';
import { calculateTotals } from '../../../shared/invoiceTotals';
import { paidSoFar } from '../../../shared/payments';

const num = (required: string) => z.number({ error: required }).refine(Number.isFinite, required);

export const itemSchema = z.object({
  id: z.string(),
  description: z.string().trim().min(1, 'Isi deskripsi item.').max(500, 'Maksimal 500 karakter.'),
  quantity: num('Isi jumlah.').refine(v => v > 0, 'Jumlah harus lebih dari 0.'),
  price: num('Isi harga.').refine(v => v >= 0, 'Harga tidak boleh negatif.'),
  tax: num('Isi pajak (0 jika tidak ada).').refine(v => v >= 0 && v <= 100, 'Pajak 0–100%.'),
});

/** Invoice form rules. Limits match firestore.rules. */
export const invoiceSchema = z
  .object({
    invoiceNumber: z.string().trim().max(60, 'Maksimal 60 karakter.'),
    date: z.string().min(1, 'Isi tanggal invoice.'),
    dueDate: z.string().min(1, 'Isi tanggal jatuh tempo.'),
    customer: z.object({
      name: z.string().trim().min(1, 'Isi nama pelanggan.').max(200, 'Maksimal 200 karakter.'),
      email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid.').max(320)]),
      address: z.string().max(1000, 'Maksimal 1000 karakter.'),
      phone: z.string().max(60, 'Maksimal 60 karakter.'),
      taxId: z.string().max(40).optional(),
    }),
    customerId: z.string().optional(),
    /** Adds a typed-in customer to the customer list on save. */
    saveCustomer: z.boolean(),
    business: z.custom<Business>(v => !!v && typeof v === 'object'),
    items: z.array(itemSchema).min(1, 'Tambahkan minimal satu item.').max(200, 'Maksimal 200 item.'),
    notes: z.string().max(5000, 'Maksimal 5000 karakter.'),
    terms: z.string().max(5000, 'Maksimal 5000 karakter.'),
    status: z.enum(INVOICE_STATUSES),
    downPaymentMode: z.enum(['percentage', 'amount']),
    downPaymentPercentage: z.number(),
    downPaymentAmount: z.number(),
    invoiceType: z.enum(['full', 'dp', 'pelunasan']),
    parentInvoiceId: z.string(),
    parentInvoiceNumber: z.string(),
    currency: z.enum(['idr', 'usd']),
    language: z.enum(['id', 'en']),
  })
  .superRefine((v, ctx) => {
    if (v.date && v.dueDate && v.dueDate < v.date) {
      ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'Jatuh tempo tidak boleh sebelum tanggal invoice.' });
    }
    if (v.status !== 'partially_paid') return;
    if (v.downPaymentMode === 'amount') {
      const { total } = calculateTotals({ items: v.items, status: v.status });
      if (!(v.downPaymentAmount > 0)) {
        ctx.addIssue({ code: 'custom', path: ['downPaymentAmount'], message: 'Isi nominal DP.' });
      } else if (v.downPaymentAmount > total) {
        ctx.addIssue({ code: 'custom', path: ['downPaymentAmount'], message: 'DP tidak boleh melebihi total invoice.' });
      }
    } else if (!(v.downPaymentPercentage > 0 && v.downPaymentPercentage <= 100)) {
      ctx.addIssue({ code: 'custom', path: ['downPaymentPercentage'], message: 'Isi persentase DP antara 1 dan 100.' });
    }
  });

export type InvoiceFormValues = z.infer<typeof invoiceSchema>;

export const newItem = (): InvoiceItem & { tax: number } => ({ id: uuidv4(), description: '', quantity: 1, price: 0, tax: 0 });

interface Defaults {
  date: string;
  dueDate: string;
  business: Business;
  notes: string;
  terms: string;
  currency: 'idr' | 'usd';
  language: 'id' | 'en';
}

/**
 * The down payment as the form shows it. Payments recorded for a partially
 * paid invoice (F5-05) show as its down payment, an amount: saving records
 * only what is added to it (see paymentsOnSave).
 */
const downPaymentValues = (
  initial: (Partial<InvoiceFormData> & { amountPaid?: number }) | undefined
): Pick<InvoiceFormValues, 'downPaymentMode' | 'downPaymentPercentage' | 'downPaymentAmount'> => {
  const recorded = initial?.amountPaid ?? 0;
  if (recorded > 0 && normalizeStatus(initial?.status) === 'partially_paid') {
    return { downPaymentMode: 'amount', downPaymentPercentage: 0, downPaymentAmount: paidSoFar(initial ?? {}) };
  }
  return {
    downPaymentMode: initial?.downPaymentMode || 'percentage',
    downPaymentPercentage: initial?.downPaymentPercentage ?? 0,
    downPaymentAmount: initial?.downPaymentAmount ?? 0,
  };
};

/** Form values for an existing or prefilled invoice, or a new one from the workspace defaults. */
export const initialValues = (initial: Partial<InvoiceFormData> | undefined, defaults: Defaults): InvoiceFormValues => ({
  // Empty means "next number from the workspace sequence", assigned when the invoice is saved.
  invoiceNumber: initial?.invoiceNumber || '',
  date: initial?.date || defaults.date,
  dueDate: initial?.dueDate || defaults.dueDate,
  customer: {
    name: initial?.customer?.name ?? '',
    email: initial?.customer?.email ?? '',
    address: initial?.customer?.address ?? '',
    phone: initial?.customer?.phone ?? '',
    ...(initial?.customer?.taxId ? { taxId: initial.customer.taxId } : {}),
  },
  customerId: initial?.customerId || undefined,
  saveCustomer: true,
  business: initial?.business || defaults.business,
  items: initial?.items?.length
    ? initial.items.map(it => ({ ...it, quantity: Number(it.quantity) || 0, price: Number(it.price) || 0, tax: Number(it.tax) || 0 }))
    : [newItem()],
  notes: initial?.notes ?? defaults.notes,
  terms: initial?.terms ?? defaults.terms,
  // New invoices start as sent (billed, awaiting payment); a draft is chosen explicitly.
  status: initial?.status ? normalizeStatus(initial.status) : 'sent',
  ...downPaymentValues(initial),
  invoiceType: initial?.invoiceType || 'full',
  parentInvoiceId: initial?.parentInvoiceId || '',
  parentInvoiceNumber: initial?.parentInvoiceNumber || '',
  currency: initial?.currency || defaults.currency,
  language: initial?.language || defaults.language,
});

/** What is saved: the form values without form-only fields. */
export const toInvoiceData = (v: InvoiceFormValues): InvoiceFormData => {
  const data: Omit<InvoiceFormValues, 'saveCustomer'> & { saveCustomer?: boolean } = { ...v };
  delete data.saveCustomer;
  const customer = { ...data.customer };
  if (!customer.taxId) delete customer.taxId;
  return { ...data, customer, customerId: data.customerId || undefined } as InvoiceFormData;
};
