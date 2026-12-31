import { describe, expect, it } from 'vitest';
import { canRemind, daysAgoLabel, daysSince, lastReminder } from './reminders';
import type { Invoice, InvoiceDelivery } from '../types/invoice';

const inv = (extra: Partial<Invoice>) => ({ total: 1000000, status: 'sent', ...extra }) as Invoice;
const delivery = (extra: Partial<InvoiceDelivery>) =>
  ({ id: 'd', channel: 'whatsapp', to: '', status: 'opened', createdAt: '2026-12-01T10:00:00.000Z', createdBy: 'u', ...extra }) as InvoiceDelivery;

describe('reminders', () => {
  it('only reminds about billed invoices with money still owed', () => {
    expect(canRemind(inv({}))).toBe(true);
    expect(canRemind(inv({ status: 'partially_paid', amountPaid: 400000 }))).toBe(true);
    expect(canRemind(inv({ status: 'partially_paid', amountPaid: 1000000 }))).toBe(false);
    expect(canRemind(inv({ status: 'draft' }))).toBe(false);
    expect(canRemind(inv({ status: 'paid' }))).toBe(false);
    expect(canRemind(inv({ status: 'void' }))).toBe(false);
    expect(canRemind(inv({ total: 0 }))).toBe(false);
  });

  it('finds the latest reminder in a newest-first log', () => {
    const log = [delivery({ id: 'a' }), delivery({ id: 'b', purpose: 'reminder' }), delivery({ id: 'c', purpose: 'reminder' })];
    expect(lastReminder(log)?.id).toBe('b');
    expect(lastReminder([delivery({})])).toBeUndefined();
    expect(lastReminder(null)).toBeUndefined();
  });

  it('says how long ago', () => {
    const now = new Date('2026-12-07T12:00:00.000Z');
    expect(daysSince('2026-12-07T08:00:00.000Z', now)).toBe(0);
    expect(daysAgoLabel('2026-12-07T08:00:00.000Z', now)).toBe('hari ini');
    expect(daysAgoLabel('2026-12-06T08:00:00.000Z', now)).toBe('kemarin');
    expect(daysAgoLabel('2026-12-01T10:00:00.000Z', now)).toBe('6 hari lalu');
    expect(daysSince('nonsense', now)).toBe(0);
  });
});
