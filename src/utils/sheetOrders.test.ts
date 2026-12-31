// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  cellDate, columnValues, guessAcceptedStatus, guessColumns, guessTab, orderTotal, parsePrice, parsePricedProduct, readOrders, type Cell,
} from './sheetOrders';
import type { ProductRecord } from '../types/product';

const FORM = ['Cap waktu', 'Nama Lengkap', 'Nomor WhatsApp', 'Alamat Lengkap', 'Pilih Produk & Varian', 'Status'];
const LIST = ['Waktu', 'Nama', 'WhatsApp', 'Alamat', 'Produk & Varian', 'Qty', 'Status', 'Keterangan'];
/** 31/12/2026 and a time, as the Sheets API gives it. */
const DAY = 46_387;
const at = (h: number, m: number) => DAY + (h * 60 + m) / 1440;

const row = (time: Cell, name: string, product: string, qty: Cell = 1, status = 'DITERIMA', phone: Cell = '08110000001'): Cell[] => [
  time, name, phone, 'Jl. Contoh 1', product, qty, status,
];
const sheet = { columns: guessColumns(LIST), acceptedStatus: 'DITERIMA' };
const read = (rows: Cell[][], imports: Parameters<typeof readOrders>[3] = [], products: ProductRecord[] = [], s = sheet) =>
  readOrders([LIST, ...rows], s, products, imports);
const product = (name: string, extra: Partial<ProductRecord> = {}): ProductRecord => ({
  id: name, name, nameKey: name.toLowerCase(), price: 45_000, currency: 'idr', tax: 0, createdAt: 't', updatedAt: 't', createdBy: 'u', ...extra,
});

describe('recognizing the sheet', () => {
  it('finds the columns of a form and of an order list', () => {
    expect(guessColumns(FORM)).toEqual({
      time: 'Cap waktu', name: 'Nama Lengkap', phone: 'Nomor WhatsApp', address: 'Alamat Lengkap', product: 'Pilih Produk & Varian', status: 'Status',
    });
    expect(guessColumns(LIST)).toMatchObject({ time: 'Waktu', name: 'Nama', quantity: 'Qty', product: 'Produk & Varian' });
    expect(guessColumns(['Timestamp', 'Email Address', 'Name', 'Order', 'Quantity', 'Unit price', 'Total harga', 'Status Pesanan'])).toEqual({
      time: 'Timestamp', email: 'Email Address', name: 'Name', product: 'Order', quantity: 'Quantity', price: 'Unit price', status: 'Status Pesanan',
    });
    expect(guessColumns(['Tanggal', 'Nama Produk', 'Nama Pemesan', 'Jumlah Pesanan'])).toEqual({
      time: 'Tanggal', product: 'Nama Produk', name: 'Nama Pemesan', quantity: 'Jumlah Pesanan',
    });
  });

  it('prefers the tab with the most order columns, not a stock list', () => {
    const tabs = [
      { title: 'Form Responses 1', header: FORM },
      { title: 'Pesanan', header: LIST },
      { title: 'Sheet1', header: [] },
      { title: 'Stok', header: ['Nama Produk & Varian', 'Stok Awal', 'Sisa Stok', 'Gambar'] },
    ];
    expect(guessTab(tabs)).toBe('Pesanan');
    expect(guessTab(tabs.filter(t => t.title !== 'Pesanan'))).toBe('Form Responses 1');
    expect(guessTab([])).toBe('');
  });

  it('knows the status for accepted orders', () => {
    const rows = [LIST, row(DAY, 'A', 'x', 1, 'DITOLAK'), row(DAY, 'B', 'x', 1, 'DITERIMA'), row(DAY, 'C', 'x', 1, 'DITERIMA')];
    expect(columnValues(rows, 'Status')).toEqual(['DITOLAK', 'DITERIMA']);
    expect(guessAcceptedStatus(['DITOLAK', 'DITERIMA'])).toBe('DITERIMA');
    expect(guessAcceptedStatus(['DIPROSES'])).toBe('');
  });
});

describe('cells', () => {
  it('reads dates', () => {
    expect(cellDate(DAY)).toBe('2026-12-31');
    expect(cellDate(at(23, 59))).toBe('2026-12-31');
    expect(cellDate('5/1/2027 0:48:02')).toBe('2027-01-05');
    expect(cellDate('2027-01-05')).toBe('2027-01-05');
    for (const bad of ['31/02/2027', 'besok', '', 12, null, undefined]) expect(cellDate(bad)).toBe('');
  });

  it.each([
    ['80k', 80_000], ['62,5 rb', 62_500], ['62.5k', 62_500], ['1,5jt', 1_500_000], ['Rp 80.000', 80_000], ['Rp80.000,-', 80_000], ['125000', 125_000], ['1,250,000', 1_250_000],
  ])('reads the price %s', (value, price) => expect(parsePrice(value)).toBe(price));

  it.each(['80', '0k', '1.500k', '80k merah', 'gratis', ''])('refuses "%s" rather than guess', value => expect(parsePrice(value)).toBeNull());

  it('takes the price out of a product name', () => {
    expect(parsePricedProduct('Phone Strap (Zoa) (30K)')).toEqual({ name: 'Phone Strap (Zoa)', price: 30_000 });
    expect(parsePricedProduct('Phone Strap (Zoa)')).toBeNull();
  });
});

describe('readOrders', () => {
  it('makes one order of the rows of one submission', async () => {
    const { orders, problems } = await read([
      row(at(0, 48), 'Sinta', 'Phone Strap Bigbang - Gdragon (50k)', 1, 'DITERIMA', 8780000002),
      row(at(6, 10), 'Rina Sari', 'Keychain Bigbang - Daesung (80k)'),
      row(at(6, 10), 'Rina  Sari', 'Keychain Daessong (60k)', 2),
      row(at(6, 10), 'Rina Sari', 'Hippers Zoa (50k)', 1, 'DITOLAK'),
      row(at(9, 0), 'Rina Sari', 'Hippers Zoa (50k)'),
      [],
    ]);
    expect(problems).toEqual([]);
    expect(orders.map(o => [o.customer.name, o.customer.phone, orderTotal(o)])).toEqual([
      ['Sinta', '08780000002', 50_000],
      ['Rina Sari', '08110000001', 200_000],
      ['Rina Sari', '08110000001', 50_000],
    ]);
    expect(orders[1]).toMatchObject({
      date: '2026-12-31',
      items: [
        { description: 'Keychain Bigbang - Daesung', quantity: 1, price: 80_000, tax: 0 },
        { description: 'Keychain Daessong', quantity: 2, price: 60_000, tax: 0 },
      ],
    });
  });

  it('reads several products from one form answer', async () => {
    const form = { columns: guessColumns(FORM), acceptedStatus: '' };
    const answer = (text: string): Cell[][] => [FORM, [at(8, 0), 'Rina', '0811', 'Jl. 1', text, 'DIPROSES']];
    const items = async (text: string, products: ProductRecord[] = []) =>
      (await readOrders(answer(text), form, products, [])).orders[0]?.items.map(i => [i.description, i.quantity, i.price]);
    expect(await items('Keychain Zoa (60k), Mug, merah (80k), Strap Zoa (30k)')).toEqual([
      ['Keychain Zoa', 1, 60_000], ['Mug, merah', 1, 80_000], ['Strap Zoa', 1, 30_000],
    ]);
    expect(await items('Keychain Zoa (60k) x2\n3x Strap Zoa (30k)')).toEqual([['Keychain Zoa', 2, 60_000], ['Strap Zoa', 3, 30_000]]);
    expect(await items('kaos hitam, Mug', [product('Kaos Hitam'), product('Mug')])).toEqual([['kaos hitam', 1, 45_000], ['Mug', 1, 45_000]]);
  });

  it('takes prices from the price column or the saved products', async () => {
    const header = [...LIST.slice(0, 6), 'Harga'];
    const s = { columns: guessColumns(header), acceptedStatus: '' };
    const { orders, problems } = await readOrders(
      [
        header,
        [DAY, 'A', '', '', 'Mug', 2, 75_000],
        [DAY, 'B', '', '', 'Mug', 1, 'Rp 70.000'],
        [DAY, 'C', '', '', 'Kaos', 1],
        [DAY, 'D', '', '', 'Kaos', 1, 'nego'],
      ],
      s,
      [product('Kaos', { tax: 11 })],
      []
    );
    expect(orders.map(o => o.items[0])).toEqual([
      { description: 'Mug', quantity: 2, price: 75_000, tax: 0 },
      { description: 'Mug', quantity: 1, price: 70_000, tax: 0 },
      { description: 'Kaos', quantity: 1, price: 45_000, tax: 11 },
    ]);
    expect(problems).toEqual([{ row: 5, name: 'D', message: 'Harga "nego" tidak terbaca.' }]);
  });

  it('reports what cannot be billed instead of guessing, for the whole order', async () => {
    const { orders, problems } = await read([
      row(at(1, 0), 'A', 'Keychain Zoa (60k)'),
      row(at(1, 0), 'A', 'Keychain Zoa'),
      row(at(2, 0), 'B', 'Keychain Zoa (60k)', ''),
      row(at(3, 0), 'C', 'Keychain Zoa (60k)', 1.5),
      row('besok', 'D', 'Keychain Zoa (60k)'),
      row(at(4, 0), 'E', 'Keychain Zoa (60k), Strap Zoa (30k)', 2),
      row(at(5, 0), 'F', ''),
    ]);
    expect(orders).toEqual([]);
    expect(problems.map(p => [p.row, p.name])).toEqual([[3, 'A'], [4, 'B'], [5, 'C'], [6, 'D'], [7, 'E'], [8, 'F']]);
    expect(problems[0].message).toMatch(/Harga "Keychain Zoa" tidak ditemukan/);
  });

  it('gives only what was not handled yet, however the sheet is sorted', async () => {
    const first = row(DAY, 'Rina', 'Keychain Zoa (60k)', 1);
    const [order] = (await read([first])).orders;
    const imports = [{ groupId: order.groupId, items: [{ description: 'Keychain Zoa', quantity: 1 }] }];
    expect((await read([first], imports)).orders).toEqual([]);

    // The same person orders again on the same day (the sheet shows only the date), above the old row.
    const again = [row(DAY, 'Rina', 'Strap Zoa (30k)', 1), row(DAY, 'rina', 'Keychain Zoa (60k)', 1, 'diterima', '+62 811-0000-001'), first];
    const { orders } = await read(again, imports);
    expect(orders).toHaveLength(1);
    expect(orders[0].items.map(i => [i.description, i.quantity])).toEqual([['Strap Zoa', 1], ['Keychain Zoa', 1]]);
    expect(orders[0].groupId).toBe(order.groupId);

    // A raised quantity is billed for the difference.
    expect((await read([row(DAY, 'Rina', 'Keychain Zoa (60k)', 3)], imports)).orders[0].items[0].quantity).toBe(2);
  });

  it('says which column is gone', async () => {
    const result = await readOrders([['Waktu', 'Nama', 'Barang'], [DAY, 'A', 'Mug (80k)']], sheet, [], []);
    expect(result).toMatchObject({ orders: [], problems: [] });
    expect(result.missingColumns).toContain('Produk & Varian');
  });
});
