import type { OrderField, OrderImport, OrderItem, OrderProblem, OrderSheetInput, SheetOrder } from '../types/order';
import type { ProductRecord } from '../types/product';
import { nameKey } from './customers';
import { whatsappNumber } from './phone';
import { findProduct } from './products';

/** A cell as the Sheets API gives it: dates are serial numbers, empty cells at the end of a row are missing. */
export type Cell = string | number | boolean | null | undefined;

const text = (cell: Cell): string => (cell === null || cell === undefined ? '' : String(cell).trim());

// ---- Columns -------------------------------------------------------------------

/** In this order, so "Status Pesanan" is a status and "Nama Produk" a product. */
const HEADER_PATTERNS: [OrderField, RegExp][] = [
  ['time', /^(cap |stempel )?waktu|timestamp|tanggal|^tgl|^date/i],
  ['email', /e-?mail/i],
  ['phone', /whats ?app|\bwa\b|telepon|\btelp|\bhp\b|handphone|phone/i],
  ['address', /alamat|address/i],
  ['status', /status/i],
  ['quantity', /\bqty\b|jumlah|kuantitas|quantity|banyaknya/i],
  ['price', /^(?!.*total).*(harga|price)/i],
  ['product', /produk|product|barang|varian|\bitem|\bmenu\b|pesanan|\border/i],
  ['name', /nama|\bname\b|pelanggan|pemesan|customer/i],
];

/** Fields an order cannot do without. */
export const REQUIRED_FIELDS: OrderField[] = ['time', 'name', 'product'];

/** Which column is which, from the titles in the first row. */
export const guessColumns = (header: Cell[]): Partial<Record<OrderField, string>> => {
  const free = header.map(text).filter(Boolean);
  const columns: Partial<Record<OrderField, string>> = {};
  for (const [field, pattern] of HEADER_PATTERNS) {
    const i = free.findIndex(title => pattern.test(title));
    if (i >= 0) columns[field] = free.splice(i, 1)[0];
  }
  return columns;
};

/**
 * The tab that looks most like a list of orders: it has the required columns
 * and the most others (a tab with quantities beats the raw form responses).
 */
export const guessTab = (tabs: { title: string; header: Cell[] }[]): string => {
  const score = (header: Cell[]) => {
    const columns = guessColumns(header);
    return Object.keys(columns).length + (REQUIRED_FIELDS.every(f => columns[f]) ? 100 : 0);
  };
  return tabs.reduce((best, tab) => (score(tab.header) > score(best.header) ? tab : best), tabs[0])?.title ?? '';
};

/** The status that means "accepted", when the sheet uses a word for it; otherwise every row counts. */
export const guessAcceptedStatus = (statuses: string[]): string =>
  statuses.find(s => /^(diterima|terima|accepted|disetujui|approved|ok|oke)$/i.test(s)) ?? '';

/** The different values of a column, as written, in order of appearance. */
export const columnValues = (rows: Cell[][], title: string | undefined): string[] => {
  const i = title ? (rows[0] ?? []).map(text).indexOf(title) : -1;
  return i < 0 ? [] : [...new Set(rows.slice(1).map(r => text(r[i])).filter(Boolean))];
};

// ---- Cells ---------------------------------------------------------------------

const DAY_MS = 86_400_000;
/** Day 0 of a spreadsheet's date numbers. */
const EPOCH = Date.UTC(1899, 11, 30);

const isoDate = (y: number, m: number, d: number): string => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : '';
};

/** YYYY-MM-DD of a date cell, or '' when it is not a date. Dates written as text are day first. */
export const cellDate = (cell: Cell): string => {
  if (typeof cell === 'number') {
    // 2000-01-01 to 2100-01-01: anything else is a number, not an order date.
    return cell >= 36_526 && cell < 73_051 ? new Date(EPOCH + Math.floor(cell) * DAY_MS).toISOString().slice(0, 10) : '';
  }
  const s = text(cell);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) return isoDate(+iso[1], +iso[2], +iso[3]);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  return local ? isoDate(+local[3], +local[2], +local[1]) : '';
};

/** A phone number typed as a number has lost its leading zero. */
const cellPhone = (cell: Cell): string => (typeof cell === 'number' ? text(cell).replace(/^8/, '08') : text(cell));

const MAX_PRICE = 1_000_000_000_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNITS: Record<string, number> = { k: 1_000, rb: 1_000, ribu: 1_000, jt: 1_000_000, juta: 1_000_000 };

/**
 * A price as people write it: 80k, 62,5rb, 1.5jt, Rp 80.000, 80000. Returns
 * null when it could mean something else (a bare 80 may be 80 thousand): a
 * wrong price is worse than none.
 */
export const parsePrice = (value: string): number | null => {
  const match = /^(?:rp\.?\s*)?(\d[\d.,]*)\s*(k|rb|ribu|jt|juta)?(?:,-)?$/i.exec(value.trim());
  if (!match) return null;
  const [, digits, unit] = match;
  let price: number;
  if (unit) {
    if (!/^\d+([.,]\d{1,2})?$/.test(digits)) return null;
    price = Math.round(Number(digits.replace(',', '.')) * UNITS[unit.toLowerCase()]);
  } else {
    if (!/^(\d{4,}|\d{1,3}(\.\d{3})+|\d{1,3}(,\d{3})+)$/.test(digits)) return null;
    price = Number(digits.replace(/[.,]/g, ''));
  }
  return price > 0 && price <= MAX_PRICE ? price : null;
};

/** `Keychain Daesung (80k)` as its name and price, or null without a clear price. */
export const parsePricedProduct = (value: string): { name: string; price: number } | null => {
  const match = /^(.*\S)\s*\(([^()]*)\)$/.exec(value.trim());
  const price = match ? parsePrice(match[2]) : null;
  return match && price ? { name: match[1], price } : null;
};

/** `Keychain (80k) x2` or `2x Keychain (80k)` as the product and how many; null when no number is given. */
const splitQuantity = (value: string): { product: string; quantity: number | null } => {
  const after = /^(.*\S)\s+[x×]\s?(\d{1,4})$/i.exec(value) ?? /^(.*\))\s*[x×]?\s*(\d{1,4})(?:\s*(?:pcs|pc|buah))?$/i.exec(value);
  if (after) return { product: after[1], quantity: Number(after[2]) };
  const before = /^(\d{1,4})\s?[x×]\s+(\S.*)$/i.exec(value);
  return before ? { product: before[2], quantity: Number(before[1]) } : { product: value, quantity: null };
};

type FoundItem = Omit<OrderItem, 'quantity'> & { quantity: number | null };

/** A product with its price: from the price column, from its own text, or from the workspace's products. */
const findItem = (value: string, products: ProductRecord[], columnPrice: number | null): FoundItem | null => {
  const { product, quantity } = splitQuantity(value);
  const priced = parsePricedProduct(product);
  const saved = findProduct(products, priced?.name ?? product);
  const price = columnPrice ?? priced?.price ?? (saved?.currency === 'idr' && saved.price > 0 ? saved.price : null);
  return price ? { description: (priced?.name ?? product).slice(0, 500), quantity, price, tax: saved?.tax ?? 0 } : null;
};

/**
 * The products in one cell. Checkbox answers of a form come as one text,
 * "A (80k), B (50k)", and a name may contain a comma itself, so a piece is
 * joined with the next until it is a product with a price.
 */
const findItems = (cell: string, products: ProductRecord[], columnPrice: number | null): FoundItem[] | string => {
  const items: FoundItem[] = [];
  for (const line of cell.split(/[\n;]+/).map(s => s.trim()).filter(Boolean)) {
    if (columnPrice) {
      items.push(findItem(line, products, columnPrice)!);
      continue;
    }
    let rest = '';
    for (const piece of line.split(/,\s+/)) {
      rest = rest ? `${rest}, ${piece}` : piece;
      const item = findItem(rest.replace(/,$/, ''), products, null);
      if (!item) continue;
      items.push(item);
      rest = '';
    }
    if (rest) return rest;
  }
  return items;
};

// ---- Orders --------------------------------------------------------------------

const hash = async (value: string): Promise<string> => {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return [...bytes.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
};

export interface ReadOrders {
  orders: SheetOrder[];
  problems: OrderProblem[];
  /** Columns named in the connection that the sheet no longer has. */
  missingColumns: string[];
}

/**
 * Orders in the sheet that have no invoice yet. Rows with the same time, phone
 * and name are one order. What was already handled is counted off per product,
 * so rows added later (or a raised quantity) give an order for the difference
 * only, and sorting or rebuilding the sheet changes nothing.
 */
export const readOrders = async (
  rows: Cell[][],
  sheet: Pick<OrderSheetInput, 'columns' | 'acceptedStatus'>,
  products: ProductRecord[],
  imports: Pick<OrderImport, 'groupId' | 'items'>[]
): Promise<ReadOrders> => {
  const header = (rows[0] ?? []).map(text);
  const index: Partial<Record<OrderField, number>> = {};
  const missingColumns: string[] = [];
  for (const [field, title] of Object.entries(sheet.columns) as [OrderField, string][]) {
    if (!title) continue;
    const i = header.indexOf(title);
    if (i < 0) missingColumns.push(title);
    else index[field] = i;
  }
  if (missingColumns.length || REQUIRED_FIELDS.some(f => index[f] === undefined)) return { orders: [], problems: [], missingColumns };

  const groups = new Map<string, { order: Omit<SheetOrder, 'groupId'>; rows: number[]; problem?: OrderProblem }>();
  const accepted = sheet.acceptedStatus.trim().toLowerCase();

  rows.slice(1).forEach((cells, i) => {
    const cell = (field: OrderField): Cell => (index[field] === undefined ? '' : cells[index[field]!]);
    const name = text(cell('name')).replace(/\s+/g, ' ').slice(0, 200);
    const product = text(cell('product'));
    if (!name && !product) return;
    if (accepted && text(cell('status')).toLowerCase() !== accepted) return;

    const row = i + 2;
    const time = cell('time');
    const phone = cellPhone(cell('phone')).slice(0, 60);
    const key = [
      typeof time === 'number' ? Math.round(time * 86_400) : text(time),
      whatsappNumber(phone) || phone,
      nameKey(name),
    ].join('|');
    let group = groups.get(key);
    if (!group) {
      const email = text(cell('email'));
      const customer = { name, phone, email: EMAIL_RE.test(email) ? email.slice(0, 320) : '', address: text(cell('address')).slice(0, 1000) };
      group = { order: { date: cellDate(time), customer, items: [] }, rows: [] };
      groups.set(key, group);
    }
    group.rows.push(row);
    const fail = (message: string) => {
      group.problem ??= { row, name: name || '(tanpa nama)', message };
    };

    if (!name) return fail('Nama pelanggan kosong.');
    if (!group.order.date) return fail('Tanggal pesanan tidak terbaca.');
    if (!product) return fail('Produk kosong.');

    const priceCell = cell('price');
    const columnPrice = typeof priceCell === 'number' ? priceCell : parsePrice(text(priceCell));
    if (index.price !== undefined && text(priceCell) && !(columnPrice && columnPrice > 0 && columnPrice <= MAX_PRICE)) {
      return fail(`Harga "${text(priceCell)}" tidak terbaca.`);
    }
    const found = findItems(product, products, columnPrice || null);
    if (typeof found === 'string') {
      return fail(`Harga "${found.slice(0, 80)}" tidak ditemukan. Tulis di nama produk, mis. (80k), atau simpan produknya di menu Produk.`);
    }

    const quantityText = text(cell('quantity'));
    if (index.quantity !== undefined && found.length === 1) {
      const quantity = Number(quantityText);
      if (!quantityText || !Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) return fail(`Jumlah "${quantityText}" tidak valid.`);
      found[0].quantity = quantity;
    } else if (found.length > 1 && ((quantityText && quantityText !== '1') || columnPrice)) {
      return fail('Satu baris berisi beberapa produk, jadi jumlah atau harganya tidak jelas untuk yang mana.');
    }
    group.order.items.push(...found.map(item => ({ ...item, quantity: item.quantity ?? 1 })));
  });

  const orders: SheetOrder[] = [];
  const problems: OrderProblem[] = [];
  for (const [key, group] of groups) {
    const groupId = await hash(key);
    const handled = new Map<string, number>();
    for (const done of imports) {
      if (done.groupId !== groupId) continue;
      for (const item of done.items) handled.set(nameKey(item.description), (handled.get(nameKey(item.description)) ?? 0) + item.quantity);
    }
    if (group.problem) {
      problems.push(group.problem);
      continue;
    }
    const items: OrderItem[] = [];
    for (const item of group.order.items) {
      const product = nameKey(item.description);
      const done = Math.min(handled.get(product) ?? 0, item.quantity);
      handled.set(product, (handled.get(product) ?? 0) - done);
      if (item.quantity > done) items.push({ ...item, quantity: item.quantity - done });
    }
    if (items.length > 200) problems.push({ row: group.rows[0], name: group.order.customer.name, message: 'Pesanan lebih dari 200 item.' });
    else if (items.length) orders.push({ ...group.order, groupId, items });
  }
  return { orders, problems, missingColumns };
};

/** Two readings of the same order are equal when nothing was added in between. */
export const sameOrder = (a: SheetOrder, b: SheetOrder): boolean =>
  a.groupId === b.groupId && JSON.stringify(a.items) === JSON.stringify(b.items);

export const orderTotal = (order: Pick<SheetOrder, 'items'>): number =>
  order.items.reduce((sum, item) => sum + item.quantity * item.price * (1 + item.tax / 100), 0);
