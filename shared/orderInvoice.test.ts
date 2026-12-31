import { describe, expect, it } from 'vitest';
import { invoiceFromOrder, parseOrder, parsePricedProduct } from './orderInvoice';

const input = (extra: Record<string, unknown> = {}) => ({
  orderId: 'a'.repeat(64) + '-1',
  date: '2026-12-31',
  customer: { name: ' Rina  Sari ', phone: '08110000001', address: 'Jakarta Selatan' },
  items: [
    { product: 'Keychain Bigbang - Daesung (80k)', quantity: 1 },
    { product: 'Mini Hippers Daessong (25k)', quantity: 2 },
  ],
  ...extra,
});
const problem = (extra: Record<string, unknown>) => {
  const result = parseOrder(input(extra));
  return 'problem' in result ? result.problem : null;
};

describe('parsePricedProduct', () => {
  it.each([
    ['Keychain Bigbang - Daesung (80k)', 'Keychain Bigbang - Daesung', 80_000],
    ['Phone Strap (Zoa) (30K)', 'Phone Strap (Zoa)', 30_000],
    ['Magnet (62.5k)', 'Magnet', 62_500],
    ['Magnet (62,5 rb)', 'Magnet', 62_500],
    ['Paket (1,5jt)', 'Paket', 1_500_000],
    ['Paket (Rp 80.000)', 'Paket', 80_000],
    ['Paket (125000)', 'Paket', 125_000],
  ])('%s', (text, name, price) => {
    expect(parsePricedProduct(text)).toEqual({ name, price });
  });

  it.each(['Keychain Daessong', 'Keychain (80)', 'Keychain (0k)', '(80k)', 'Keychain (80k) merah', 'Keychain (1.500k)', 'Keychain (Zoa)', ''])(
    'refuses "%s" rather than guess',
    text => {
      expect(parsePricedProduct(text)).toBeNull();
    }
  );
});

describe('parseOrder', () => {
  it('reads an order with several products', () => {
    expect(parseOrder(input())).toEqual({
      order: {
        orderId: 'a'.repeat(64) + '-1',
        date: '2026-12-31',
        customer: { name: 'Rina Sari', phone: '08110000001', address: 'Jakarta Selatan' },
        items: [
          { description: 'Keychain Bigbang - Daesung', quantity: 1, price: 80_000 },
          { description: 'Mini Hippers Daessong', quantity: 2, price: 25_000 },
        ],
      },
    });
  });

  it('says what is wrong, naming the product', () => {
    expect(problem({ items: [{ product: 'Keychain Zoa', quantity: 1 }] })).toMatch(/Harga tidak terbaca pada "Keychain Zoa"/);
    expect(problem({ items: [{ product: 'Keychain Zoa (60k)', quantity: 0 }] })).toMatch(/Qty tidak valid pada "Keychain Zoa/);
    expect(problem({ items: [{ product: 'Keychain Zoa (60k)', quantity: 1.5 }] })).toMatch(/Qty/);
    expect(problem({ items: [] })).toMatch(/item/);
    expect(problem({ customer: { name: ' ' } })).toMatch(/Nama/);
    expect(problem({ date: '2026-02-30' })).toMatch(/Tanggal/);
    expect(problem({ date: '31/12/2026' })).toMatch(/Tanggal/);
    expect(problem({ orderId: 'x/../y' })).toMatch(/ID/);
    expect('problem' in parseOrder(null)).toBe(true);
    expect('problem' in parseOrder('x')).toBe(true);
  });
});

describe('invoiceFromOrder', () => {
  it('is a draft in rupiah with the workspace defaults', () => {
    const parsed = parseOrder(input());
    if (!('order' in parsed)) throw new Error('order expected');
    const meta = { invoiceNumber: 'INV/1', invoiceNumberKey: 'inv/1', customerId: 'c1', createdBy: 'owner', now: 't' };
    const org = { name: 'Klei Mate', bankAccounts: [{ bank: 'BCA', accountNumber: '123', accountName: 'K' }], defaults: { notes: 'Terima kasih', terms: '', dueDays: 3 } };
    expect(invoiceFromOrder(parsed.order, org, meta)).toMatchObject({
      status: 'draft',
      currency: 'idr',
      date: '2026-12-31',
      dueDate: '2027-01-03',
      notes: 'Terima kasih',
      business: { name: 'Klei Mate', bankAccounts: [{ bank: 'BCA', accountNumber: '123', accountName: 'K' }] },
      items: [{ id: 'item-1', tax: 0, price: 80_000 }, { id: 'item-2' }],
    });
    expect(invoiceFromOrder(parsed.order, {}, meta).dueDate).toBe('2027-01-30');
  });
});
