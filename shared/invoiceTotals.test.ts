import { describe, expect, it } from 'vitest';
import { calculateTotals, totalsPatch } from './invoiceTotals';

const items = [
  { id: '1', description: 'Desain', quantity: 2, price: 500_000, tax: 11 },
  { id: '2', description: 'Cetak', quantity: 1, price: 250_000 },
];

describe('calculateTotals', () => {
  it('sums subtotal, per-item tax and total', () => {
    const r = calculateTotals({ items, status: 'sent' });
    expect(r.subtotal).toBe(1_250_000);
    expect(r.taxTotal).toBe(110_000);
    expect(r.total).toBe(1_360_000);
    expect(r.balanceDue).toBe(1_360_000);
  });

  it('still reads the status names of earlier versions', () => {
    expect(calculateTotals({ items, status: 'Dp', downPaymentPercentage: 25 }).downPaymentAmount).toBe(340_000);
    expect(calculateTotals({ items, status: 'Lunas', downPaymentPercentage: 25 }).downPaymentAmount).toBe(0);
  });

  it('ignores down payment fields unless the invoice is partially paid', () => {
    const r = calculateTotals({ items, status: 'paid', downPaymentMode: 'percentage', downPaymentPercentage: 50 });
    expect(r.downPaymentAmount).toBe(0);
    expect(r.downPaymentPercentage).toBe(0);
    expect(r.balanceDue).toBe(r.total);
  });

  it('computes DP amount from a percentage', () => {
    const r = calculateTotals({ items, status: 'partially_paid', downPaymentMode: 'percentage', downPaymentPercentage: 25 });
    expect(r.downPaymentAmount).toBe(340_000);
    expect(r.balanceDue).toBe(1_020_000);
  });

  it('clamps a DP percentage to 0–100', () => {
    expect(calculateTotals({ items, status: 'partially_paid', downPaymentPercentage: 150 }).downPaymentPercentage).toBe(100);
    expect(calculateTotals({ items, status: 'partially_paid', downPaymentPercentage: -10 }).downPaymentPercentage).toBe(0);
  });

  it('computes the percentage from a fixed DP amount and clamps it to the total', () => {
    const r = calculateTotals({ items, status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 680_000 });
    expect(r.downPaymentPercentage).toBe(50);
    expect(r.balanceDue).toBe(680_000);

    const over = calculateTotals({ items, status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 9_999_999 });
    expect(over.downPaymentAmount).toBe(1_360_000);
    expect(over.balanceDue).toBe(0);
  });

  it('never lets a negative fixed DP raise the balance above the total', () => {
    const r = calculateTotals({ items, status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: -100 });
    expect(r.downPaymentAmount).toBe(0);
    expect(r.balanceDue).toBe(r.total);
  });

  it('handles an empty invoice', () => {
    const r = calculateTotals({ items: [], status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 100 });
    expect(r).toEqual({ subtotal: 0, taxTotal: 0, total: 0, downPaymentPercentage: 0, downPaymentAmount: 0, balanceDue: 0 });
  });
});

describe('calculateTotals with untrusted input', () => {
  it('counts values that are not numbers as 0, and numeric text as its number', () => {
    const r = calculateTotals({
      items: [
        { quantity: '2', price: 100 },
        { quantity: 1, price: Number.NaN },
        { quantity: 1, price: Number.POSITIVE_INFINITY },
        null,
        { quantity: 3, price: 100, tax: '11' },
        { quantity: 'dua', price: 100 },
      ],
      status: 'partially_paid',
      downPaymentPercentage: 'semua',
    });
    expect(r).toEqual({ subtotal: 500, taxTotal: 33, total: 533, downPaymentPercentage: 0, downPaymentAmount: 0, balanceDue: 533 });
  });

  it('treats items that are not a list as no items', () => {
    expect(calculateTotals({ items: 'banyak', status: 'sent' }).total).toBe(0);
    expect(calculateTotals({ status: 'sent' }).total).toBe(0);
  });
});

describe('totalsPatch', () => {
  const stored = (extra: Record<string, unknown> = {}) => ({ items, status: 'sent', ...extra });

  it('fills in totals that are missing', () => {
    expect(totalsPatch(stored())).toEqual({
      subtotal: 1_250_000, taxTotal: 110_000, total: 1_360_000, balanceDue: 1_360_000,
      downPaymentPercentage: 0, downPaymentAmount: 0,
    });
  });

  it('replaces totals that do not match the items', () => {
    const doc = stored({ ...calculateTotals(stored()), total: 1, balanceDue: 1 });
    expect(totalsPatch(doc)).toEqual({ total: 1_360_000, balanceDue: 1_360_000 });
  });

  it('normalizes the down payment', () => {
    const doc = stored({ ...calculateTotals(stored()), status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 9_999_999 });
    expect(totalsPatch(doc)).toMatchObject({ downPaymentAmount: 1_360_000, downPaymentPercentage: 100, balanceDue: 0 });
  });

  it('returns null once the document matches, so a write-back settles', () => {
    for (const extra of [
      {},
      { status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 123_457 },
      { status: 'partially_paid', downPaymentMode: 'percentage', downPaymentPercentage: 33.3 },
      { items: [{ quantity: 3, price: 0.1, tax: 11 }] },
    ]) {
      const doc: Record<string, unknown> = stored(extra);
      Object.assign(doc, totalsPatch(doc));
      expect(totalsPatch(doc)).toBeNull();
    }
  });
});

describe('calculateTotals with recorded payments (F5-05)', () => {
  it('takes the payments off the balance', () => {
    expect(calculateTotals({ items, status: 'partially_paid', amountPaid: 360_000 }).balanceDue).toBe(1_000_000);
    expect(calculateTotals({ items, status: 'paid', amountPaid: 2_000_000 }).balanceDue).toBe(0);
  });

  it('counts a down payment of an earlier version on top of the payments', () => {
    const r = calculateTotals({ items, status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 360_000, amountPaid: 500_000 });
    expect(r.balanceDue).toBe(500_000);
  });
});
