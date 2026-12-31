/**
 * Orders from the Google Sheet (Google Form + Apps Script) as draft invoices.
 * The script sends the order as it stands in the sheet; reading and checking
 * it happens here, in functions/src/orders.ts.
 *
 * Self-contained on purpose: functions/ compiles this file on its own.
 */
import { addDays, businessFromOrganization, DEFAULT_DUE_DAYS, type BusinessProfile } from './newInvoice';

export interface OrderItem {
  description: string;
  quantity: number;
  price: number;
}

export interface Order {
  /** Stays the same when the script sends an order again, so it is invoiced once. */
  orderId: string;
  /** YYYY-MM-DD */
  date: string;
  customer: { name: string; phone: string; address: string };
  items: OrderItem[];
}

const MAX_PRICE = 1_000_000_000_000;
const MAX_QUANTITY = 10_000;
const UNITS: Record<string, number> = { k: 1_000, rb: 1_000, ribu: 1_000, jt: 1_000_000, juta: 1_000_000 };
const PRICE_RE = /^(.*\S)\s*\(\s*(?:rp\.?\s*)?([\d.,]+)\s*(k|rb|ribu|jt|juta)?\s*\)$/i;

/**
 * Splits a product as the form lists it, `Keychain Bigbang - Daesung (80k)`,
 * into its name and price. Returns null when the price is missing or could be
 * read in more than one way: a wrong price is worse than none.
 */
export const parsePricedProduct = (text: string): { name: string; price: number } | null => {
  const match = PRICE_RE.exec(text.trim());
  if (!match) return null;
  const [, name, digits, unit] = match;
  let price: number;
  if (unit) {
    // 80k, 62.5k, 1,5jt
    if (!/^\d+([.,]\d{1,2})?$/.test(digits)) return null;
    price = Math.round(Number(digits.replace(',', '.')) * UNITS[unit.toLowerCase()]);
  } else {
    // 80000, 80.000, 1,250,000. A bare (80) is not a price: it may mean 80 thousand.
    if (!/^(\d{4,}|\d{1,3}(\.\d{3})+|\d{1,3}(,\d{3})+)$/.test(digits)) return null;
    price = Number(digits.replace(/[.,]/g, ''));
  }
  return price > 0 && price <= MAX_PRICE ? { name, price } : null;
};

const isDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** An order as sent by the script, checked; or, in words for the sheet, what is wrong with it. */
export const parseOrder = (input: unknown): { order: Order } | { problem: string } => {
  const data = record(input);
  const customer = record(data.customer);
  const orderId = text(data.orderId);
  if (!/^[A-Za-z0-9-]{16,100}$/.test(orderId)) return { problem: 'ID pesanan tidak valid.' };
  if (!isDate(data.date)) return { problem: 'Tanggal pesanan tidak valid.' };

  const name = text(customer.name).replace(/\s+/g, ' ');
  const phone = text(customer.phone);
  const address = text(customer.address);
  if (!name) return { problem: 'Nama pelanggan kosong.' };
  if (name.length > 200) return { problem: 'Nama pelanggan lebih dari 200 karakter.' };
  if (phone.length > 60) return { problem: 'Nomor WhatsApp lebih dari 60 karakter.' };
  if (address.length > 1000) return { problem: 'Alamat lebih dari 1000 karakter.' };

  if (!Array.isArray(data.items) || !data.items.length) return { problem: 'Pesanan tidak punya item.' };
  if (data.items.length > 200) return { problem: 'Pesanan lebih dari 200 item.' };
  const items: OrderItem[] = [];
  for (const raw of data.items) {
    const item = record(raw);
    const product = text(item.product);
    const label = product.slice(0, 80) || '(kosong)';
    const parsed = parsePricedProduct(product);
    if (!parsed) return { problem: `Harga tidak terbaca pada "${label}". Contoh yang benar: Nama Produk (80k).` };
    if (parsed.name.length > 500) return { problem: `Nama produk terlalu panjang: "${label}".` };
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return { problem: `Qty tidak valid pada "${label}".` };
    }
    items.push({ description: parsed.name, quantity, price: parsed.price });
  }
  return { order: { orderId, date: data.date, customer: { name, phone, address }, items } };
};

interface OrderWorkspace extends BusinessProfile {
  defaults?: { notes?: string; terms?: string; dueDays?: number };
}

/**
 * The invoice of an order, with the same fields the app writes for a new one
 * (InvoiceContext). Always a draft in rupiah: shipping is not in the sheet, so
 * the owner completes it before sending. Totals are added by
 * recomputeInvoiceTotals.
 */
export const invoiceFromOrder = (
  order: Order,
  org: OrderWorkspace,
  meta: { invoiceNumber: string; invoiceNumberKey: string; customerId: string; createdBy: string; now: string }
) => ({
  invoiceNumber: meta.invoiceNumber,
  invoiceNumberKey: meta.invoiceNumberKey,
  date: order.date,
  dueDate: addDays(order.date, org.defaults?.dueDays ?? DEFAULT_DUE_DAYS),
  customer: { name: order.customer.name, email: '', address: order.customer.address, phone: order.customer.phone },
  customerId: meta.customerId,
  business: businessFromOrganization(org),
  items: order.items.map((item, i) => ({ id: `item-${i + 1}`, ...item, tax: 0 })),
  notes: org.defaults?.notes ?? '',
  terms: org.defaults?.terms ?? '',
  status: 'draft' as const,
  downPaymentMode: 'percentage' as const,
  downPaymentPercentage: 0,
  downPaymentAmount: 0,
  invoiceType: 'full' as const,
  parentInvoiceId: '',
  parentInvoiceNumber: '',
  currency: 'idr' as const,
  language: 'id' as const,
  createdBy: meta.createdBy,
  createdAt: meta.now,
  updatedAt: meta.now,
});
