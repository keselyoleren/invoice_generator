import { describe, expect, it } from 'vitest';
import { exportFilename, workspaceSheets } from './workspaceExport';
import type { Invoice, InvoicePayment } from '../types/invoice';
import type { CustomerRecord } from '../types/customer';

const inv = (id: string, extra: Partial<Invoice> = {}) =>
  ({
    id, invoiceNumber: `INV-${id}`, date: '2026-12-01', dueDate: '2026-12-15', status: 'sent', currency: 'idr', language: 'id',
    customer: { name: 'Rina', email: 'r@x.id', address: '', phone: '0812' }, business: { name: 'Studio', email: '', address: '' },
    items: [{ id: 'a', description: 'Desain', quantity: 2, price: 450_000, tax: 11 }],
    subtotal: 900_000, taxTotal: 99_000, total: 999_000, createdAt: '', ...extra,
  }) as Invoice;
const pay = (amount: number, extra: Partial<InvoicePayment> = {}): InvoicePayment => ({
  id: 'p', amount, date: '2026-12-05', method: 'transfer', createdAt: '', createdBy: 'u', ...extra,
});
const customer = { id: 'c1', name: 'Rina', email: 'r@x.id', phone: '0812', address: 'Bandung', nameKey: 'rina', createdAt: '', updatedAt: '', createdBy: 'u' } as CustomerRecord;

describe('workspaceSheets', () => {
  const sheets = workspaceSheets({
    invoices: [
      inv('2', { date: '2026-12-03', status: 'partially_paid', amountPaid: 500_000, customerId: 'c1' }),
      inv('1', { status: 'void', customerId: 'c1' }),
    ],
    payments: { '2': [pay(300_000, { date: '2026-12-06', proofPath: 'x' }), pay(200_000, { source: 'down_payment', method: 'cash' })] },
    customers: [customer],
    products: [{ id: 'p1', name: 'Desain logo', nameKey: 'desain logo', price: 2_500_000, currency: 'idr', tax: 11, createdAt: '', updatedAt: '', createdBy: 'u' }],
    today: '2026-12-20',
  });
  const [invoices, items, payments, customers, products] = sheets;

  it('lists products with price and tax as numbers', () => {
    expect(products.rows).toEqual([['Desain logo', 2_500_000, 'IDR', 11, undefined]]);
  });

  it('makes one sheet each for invoices, items, payments, customers and products', () => {
    expect(sheets.map(s => s.name)).toEqual(['Invoice', 'Item', 'Pembayaran', 'Pelanggan', 'Produk']);
    for (const s of sheets) for (const row of s.rows) expect(row).toHaveLength(s.columns.length);
  });

  it('lists invoices by date with status, paid and balance as numbers', () => {
    const col = (name: string) => invoices.columns.findIndex(c => c.header === name);
    expect(invoices.rows.map(r => r[0])).toEqual(['INV-1', 'INV-2']);
    expect(invoices.rows[0][col('Status')]).toBe('Dibatalkan');
    expect(invoices.rows[0][col('Sisa')]).toBe(0);
    expect(invoices.rows[1][col('Status')]).toBe('Jatuh Tempo');
    expect(invoices.rows[1][col('Dibayar')]).toBe(500_000);
    expect(invoices.rows[1][col('Sisa')]).toBe(499_000);
    expect(invoices.rows[1][col('Mata uang')]).toBe('IDR');
  });

  it('lists items, payments in date order and customers with their invoice count', () => {
    expect(items.rows[0]).toEqual(['INV-1', 'Desain', 2, 450_000, 11, 900_000, 'IDR']);
    expect(payments.rows.map(r => [r[2], r[3], r[5], r[6], r[8]])).toEqual([
      ['2026-12-05', 200_000, 'Tunai', 'Uang muka', 'Tidak'],
      ['2026-12-06', 300_000, 'Transfer bank', 'Dicatat', 'Ya'],
    ]);
    expect(customers.rows).toEqual([['Rina', 'r@x.id', '0812', 'Bandung', undefined, undefined, 2]]);
  });

  it('names the file after the workspace and the day', () => {
    expect(exportFilename('Studio Kopi & Co.', '2026-12-07')).toBe('tagihin-studio-kopi-co-2026-12-07.xlsx');
    expect(exportFilename('', '2026-12-07')).toBe('tagihin-2026-12-07.xlsx');
  });
});
