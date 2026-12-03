import { describe, expect, it } from 'vitest';
import { calculateTotals } from './totals';
import type { InvoiceItem } from '../types/invoice';

const items: InvoiceItem[] = [
  { id: '1', description: 'Desain', quantity: 2, price: 500_000, tax: 11 },
  { id: '2', description: 'Cetak', quantity: 1, price: 250_000 },
];

describe('calculateTotals', () => {
  it('sums subtotal, per-item tax and total', () => {
    const r = calculateTotals({ items, status: 'Belum Terbayar' });
    expect(r.subtotal).toBe(1_250_000);
    expect(r.taxTotal).toBe(110_000);
    expect(r.total).toBe(1_360_000);
    expect(r.balanceDue).toBe(1_360_000);
  });

  it('ignores down payment fields unless status is Dp', () => {
    const r = calculateTotals({ items, status: 'Lunas', downPaymentMode: 'percentage', downPaymentPercentage: 50 });
    expect(r.downPaymentAmount).toBe(0);
    expect(r.downPaymentPercentage).toBe(0);
    expect(r.balanceDue).toBe(r.total);
  });

  it('computes DP amount from a percentage', () => {
    const r = calculateTotals({ items, status: 'Dp', downPaymentMode: 'percentage', downPaymentPercentage: 25 });
    expect(r.downPaymentAmount).toBe(340_000);
    expect(r.balanceDue).toBe(1_020_000);
  });

  it('clamps a DP percentage to 0–100', () => {
    expect(calculateTotals({ items, status: 'Dp', downPaymentPercentage: 150 }).downPaymentPercentage).toBe(100);
    expect(calculateTotals({ items, status: 'Dp', downPaymentPercentage: -10 }).downPaymentPercentage).toBe(0);
  });

  it('computes the percentage from a fixed DP amount and clamps it to the total', () => {
    const r = calculateTotals({ items, status: 'Dp', downPaymentMode: 'amount', downPaymentAmount: 680_000 });
    expect(r.downPaymentPercentage).toBe(50);
    expect(r.balanceDue).toBe(680_000);

    const over = calculateTotals({ items, status: 'Dp', downPaymentMode: 'amount', downPaymentAmount: 9_999_999 });
    expect(over.downPaymentAmount).toBe(1_360_000);
    expect(over.balanceDue).toBe(0);
  });

  it('never lets a negative fixed DP raise the balance above the total', () => {
    const r = calculateTotals({ items, status: 'Dp', downPaymentMode: 'amount', downPaymentAmount: -100 });
    expect(r.downPaymentAmount).toBe(0);
    expect(r.balanceDue).toBe(r.total);
  });

  it('handles an empty invoice', () => {
    const r = calculateTotals({ items: [], status: 'Dp', downPaymentMode: 'amount', downPaymentAmount: 100 });
    expect(r).toEqual({ subtotal: 0, taxTotal: 0, total: 0, downPaymentPercentage: 0, downPaymentAmount: 0, balanceDue: 0 });
  });
});
