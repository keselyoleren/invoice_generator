import { describe, expect, it } from 'vitest';
import { displayStatus, normalizeStatus, todayIn } from './invoiceStatus';

describe('normalizeStatus', () => {
  it('keeps current codes', () => {
    for (const s of ['draft', 'sent', 'partially_paid', 'paid', 'void']) expect(normalizeStatus(s)).toBe(s);
  });

  it('maps statuses of earlier versions', () => {
    expect(normalizeStatus('Dp')).toBe('partially_paid');
    expect(normalizeStatus('Belum Terbayar')).toBe('sent');
    expect(normalizeStatus('Lunas')).toBe('paid');
    expect(normalizeStatus('Paid')).toBe('paid');
  });

  it('treats anything unknown as sent', () => {
    for (const s of [undefined, null, '', 'Dibayar', 42]) expect(normalizeStatus(s)).toBe('sent');
  });
});

describe('displayStatus', () => {
  const today = '2026-12-04';

  it('shows sent and partially paid invoices past their due date as overdue', () => {
    expect(displayStatus({ status: 'sent', dueDate: '2026-12-03' }, today)).toBe('overdue');
    expect(displayStatus({ status: 'partially_paid', dueDate: '2026-11-01' }, today)).toBe('overdue');
    expect(displayStatus({ status: 'Belum Terbayar', dueDate: '2026-12-03' }, today)).toBe('overdue');
  });

  it('is not overdue on the due date itself or before', () => {
    expect(displayStatus({ status: 'sent', dueDate: today }, today)).toBe('sent');
    expect(displayStatus({ status: 'sent', dueDate: '2026-12-31' }, today)).toBe('sent');
  });

  it('never marks draft, paid or void invoices overdue', () => {
    for (const status of ['draft', 'paid', 'void'] as const) {
      expect(displayStatus({ status, dueDate: '2020-01-01' }, today)).toBe(status);
    }
  });

  it('ignores a missing or malformed due date', () => {
    expect(displayStatus({ status: 'sent', dueDate: '' }, today)).toBe('sent');
    expect(displayStatus({ status: 'sent' }, today)).toBe('sent');
    expect(displayStatus({ status: 'sent', dueDate: '3/12/2026' }, today)).toBe('sent');
  });
});

describe('todayIn', () => {
  it('gives the date in the requested time zone', () => {
    const now = new Date('2026-12-03T18:30:00Z'); // 01:30 on the 4th in Jakarta
    expect(todayIn('Asia/Jakarta', now)).toBe('2026-12-04');
    expect(todayIn('UTC', now)).toBe('2026-12-03');
  });
});
