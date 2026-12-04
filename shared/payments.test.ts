import { describe, expect, it } from 'vitest';
import { legacyDownPayment, paidSoFar, statusForPayments, sumPayments } from './payments';

describe('payments', () => {
  it('adds up positive amounts only', () => {
    expect(sumPayments([{ amount: 100 }, { amount: 250.5 }, { amount: -5 }, { amount: 'x' }, {}])).toBe(350.5);
  });

  it('counts an old down payment only on a partially paid invoice', () => {
    expect(legacyDownPayment({ status: 'partially_paid', downPaymentAmount: 300 })).toBe(300);
    expect(legacyDownPayment({ status: 'Dp', downPaymentAmount: 300 })).toBe(300);
    expect(legacyDownPayment({ status: 'paid', downPaymentAmount: 300 })).toBe(0);
    expect(paidSoFar({ status: 'partially_paid', downPaymentAmount: 300, amountPaid: 200 })).toBe(500);
    expect(paidSoFar({ status: 'sent' })).toBe(0);
  });

  it('moves the status up with what was paid', () => {
    expect(statusForPayments('sent', 1000, 300)).toBe('partially_paid');
    expect(statusForPayments('draft', 1000, 1000)).toBe('paid');
    expect(statusForPayments('paid', 1000, 400)).toBe('partially_paid');
    expect(statusForPayments('partially_paid', 1000, 1200)).toBe('paid');
    expect(statusForPayments('void', 1000, 1000)).toBe('void');
  });

  it('keeps a status set by hand when nothing is paid, unless payments were removed', () => {
    expect(statusForPayments('paid', 1000, 0)).toBe('paid');
    expect(statusForPayments('partially_paid', 1000, 0)).toBe('partially_paid');
    expect(statusForPayments('paid', 1000, 0, { demote: true })).toBe('sent');
    expect(statusForPayments('partially_paid', 1000, 0, { demote: true })).toBe('sent');
    expect(statusForPayments('draft', 1000, 0, { demote: true })).toBe('draft');
  });
});
