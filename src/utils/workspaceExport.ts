import { displayStatus } from '../../shared/invoiceStatus';
import { statusLabel } from './invoiceStatus';
import { invoiceBalance, invoicePaid, paymentMethodLabel } from './payments';
import type { Sheet } from './xlsx';
import type { Invoice, InvoicePayment } from '../types/invoice';
import type { CustomerRecord } from '../types/customer';
import type { ProductRecord } from '../types/product';

/**
 * Everything a workspace holds, as sheets of one Excel workbook: so the data
 * is the business's own and can leave with it at any time. Amounts are
 * numbers (in each invoice's currency, named in its own column), dates real
 * dates.
 */

const TYPE_LABELS: Record<string, string> = { full: 'Penuh', dp: 'DP', pelunasan: 'Pelunasan' };
const SOURCE_LABELS: Record<string, string> = {
  manual: 'Dicatat',
  down_payment: 'Uang muka',
  mark_paid: 'Ditandai lunas',
  settlement: 'Pelunasan',
};

const byNumber = (a: Invoice, b: Invoice) => (a.date || '').localeCompare(b.date || '') || (a.invoiceNumber || '').localeCompare(b.invoiceNumber || '');

export interface WorkspaceData {
  invoices: Invoice[];
  /** Payments by invoice id. */
  payments: Record<string, InvoicePayment[]>;
  customers: CustomerRecord[];
  products?: ProductRecord[];
  /** YYYY-MM-DD, for the overdue status. */
  today: string;
}

export const workspaceSheets = ({ invoices, payments, customers, products = [], today }: WorkspaceData): Sheet[] => {
  const sorted = [...invoices].sort(byNumber);

  const invoiceSheet: Sheet = {
    name: 'Invoice',
    columns: [
      { header: 'Nomor', width: 20 },
      { header: 'Tanggal', type: 'date', width: 12 },
      { header: 'Jatuh tempo', type: 'date', width: 12 },
      { header: 'Pelanggan', width: 28 },
      { header: 'Email pelanggan', width: 26 },
      { header: 'Telepon pelanggan', width: 18 },
      { header: 'NPWP pelanggan', width: 20 },
      { header: 'Status', width: 16 },
      { header: 'Jenis', width: 11 },
      { header: 'Invoice DP', width: 20 },
      { header: 'Mata uang', width: 10 },
      { header: 'Subtotal', type: 'money', width: 15 },
      { header: 'Pajak', type: 'money', width: 13 },
      { header: 'Total', type: 'money', width: 15 },
      { header: 'Dibayar', type: 'money', width: 15 },
      { header: 'Sisa', type: 'money', width: 15 },
      { header: 'Catatan', width: 40 },
      { header: 'Syarat', width: 40 },
    ],
    rows: sorted.map(inv => {
      const status = displayStatus(inv, today);
      const voided = status === 'void';
      return [
        inv.invoiceNumber,
        inv.date,
        inv.dueDate,
        inv.customer?.name,
        inv.customer?.email,
        inv.customer?.phone,
        inv.customer?.taxId,
        statusLabel(status, 'id'),
        TYPE_LABELS[inv.invoiceType ?? 'full'] ?? inv.invoiceType,
        inv.parentInvoiceNumber,
        (inv.currency || 'idr').toUpperCase(),
        inv.subtotal ?? 0,
        inv.taxTotal ?? 0,
        inv.total ?? 0,
        invoicePaid(inv),
        voided ? 0 : invoiceBalance(inv),
        inv.notes,
        inv.terms,
      ];
    }),
  };

  const itemSheet: Sheet = {
    name: 'Item',
    columns: [
      { header: 'Nomor invoice', width: 20 },
      { header: 'Deskripsi', width: 40 },
      { header: 'Jumlah', type: 'number', width: 9 },
      { header: 'Harga', type: 'money', width: 15 },
      { header: 'Pajak (%)', type: 'number', width: 10 },
      { header: 'Subtotal', type: 'money', width: 15 },
      { header: 'Mata uang', width: 10 },
    ],
    rows: sorted.flatMap(inv =>
      (inv.items ?? []).map(item => {
        const qty = Number(item.quantity) || 0;
        const price = Number(item.price) || 0;
        return [inv.invoiceNumber, item.description, qty, price, Number(item.tax) || 0, qty * price, (inv.currency || 'idr').toUpperCase()];
      })
    ),
  };

  const paymentSheet: Sheet = {
    name: 'Pembayaran',
    columns: [
      { header: 'Nomor invoice', width: 20 },
      { header: 'Pelanggan', width: 28 },
      { header: 'Tanggal', type: 'date', width: 12 },
      { header: 'Jumlah', type: 'money', width: 15 },
      { header: 'Mata uang', width: 10 },
      { header: 'Metode', width: 14 },
      { header: 'Asal', width: 14 },
      { header: 'Catatan', width: 40 },
      { header: 'Ada bukti', width: 10 },
    ],
    rows: sorted.flatMap(inv =>
      [...(payments[inv.id] ?? [])]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(p => [
          inv.invoiceNumber,
          inv.customer?.name,
          p.date,
          p.amount,
          (inv.currency || 'idr').toUpperCase(),
          paymentMethodLabel(p.method),
          SOURCE_LABELS[p.source ?? 'manual'] ?? p.source,
          p.note,
          p.proofPath ? 'Ya' : 'Tidak',
        ])
    ),
  };

  const customerSheet: Sheet = {
    name: 'Pelanggan',
    columns: [
      { header: 'Nama', width: 28 },
      { header: 'Email', width: 26 },
      { header: 'Telepon', width: 18 },
      { header: 'Alamat', width: 40 },
      { header: 'NPWP', width: 20 },
      { header: 'Catatan', width: 40 },
      { header: 'Jumlah invoice', type: 'number', width: 14 },
    ],
    rows: [...customers]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(c => [c.name, c.email, c.phone, c.address, c.taxId, c.notes, invoices.filter(inv => inv.customerId === c.id).length]),
  };

  const productSheet: Sheet = {
    name: 'Produk',
    columns: [
      { header: 'Nama', width: 36 },
      { header: 'Harga', type: 'number', width: 16 },
      { header: 'Mata uang', width: 10 },
      { header: 'Pajak %', type: 'number', width: 10 },
      { header: 'Catatan', width: 40 },
    ],
    rows: [...products]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(p => [p.name, p.price, p.currency.toUpperCase(), p.tax, p.notes]),
  };

  return [invoiceSheet, itemSheet, paymentSheet, customerSheet, productSheet];
};

/** File name of the export: tagihin-<workspace>-<date>.xlsx. */
export const exportFilename = (workspaceName: string, today: string) => {
  const slug = workspaceName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `tagihin-${slug ? `${slug}-` : ''}${today}.xlsx`;
};
