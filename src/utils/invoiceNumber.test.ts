import { describe, expect, it } from 'vitest';
import { formatInvoiceNumber, invoiceNumberKey, normalizeNumbering, numberingPeriod, validateNumbering } from './invoiceNumber';

describe('formatInvoiceNumber', () => {
  it('fills date tokens and pads the sequence', () => {
    expect(formatInvoiceNumber('INV/{YYYY}/{MM}/{SEQ:4}', '2026-12-03', 1)).toBe('INV/2026/12/0001');
    expect(formatInvoiceNumber('{YY}{MM}{DD}-{SEQ}', '2026-02-09', 42)).toBe('260209-42');
    expect(formatInvoiceNumber('A-{SEQ:3}', '2026-01-01', 12345)).toBe('A-12345');
  });
});

describe('numberingPeriod', () => {
  it('groups by year, month or never', () => {
    expect(numberingPeriod('yearly', '2026-12-03')).toBe('2026');
    expect(numberingPeriod('monthly', '2026-12-03')).toBe('2026-12');
    expect(numberingPeriod('never', '2026-12-03')).toBe('all');
  });
});

describe('validateNumbering', () => {
  it('accepts sensible formats', () => {
    expect(validateNumbering({ format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' })).toBeNull();
    expect(validateNumbering({ format: 'INV-{YY}-{SEQ:5}', reset: 'yearly' })).toBeNull();
    expect(validateNumbering({ format: 'NO-{SEQ:6}', reset: 'never' })).toBeNull();
  });

  it('rejects formats that would repeat or break', () => {
    expect(validateNumbering({ format: '', reset: 'never' })).toMatch(/wajib/);
    expect(validateNumbering({ format: 'INV-{YYYY}', reset: 'yearly' })).toMatch(/SEQ/);
    expect(validateNumbering({ format: '{SEQ}-{SEQ}', reset: 'never' })).toMatch(/SEQ/);
    expect(validateNumbering({ format: 'INV/{YYYY}/{SEQ:4}', reset: 'monthly' })).toMatch(/\{MM\}/);
    expect(validateNumbering({ format: 'INV/{SEQ:4}', reset: 'yearly' })).toMatch(/YYYY/);
    expect(validateNumbering({ format: 'INV/{TAHUN}/{SEQ}', reset: 'never' })).toMatch(/tidak dikenal/);
    expect(validateNumbering({ format: 'INV#{SEQ}', reset: 'never' })).toMatch(/#/);
    expect(validateNumbering({ format: 'X-{SEQ:9}', reset: 'never' })).toMatch(/1–8/);
    expect(validateNumbering({ format: 'A'.repeat(40) + '{SEQ}', reset: 'never' })).toMatch(/maksimal/);
  });
});

describe('helpers', () => {
  it('normalizes and compares numbers', () => {
    expect(normalizeNumbering(undefined)).toEqual({ format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' });
    expect(normalizeNumbering({ format: ' X-{SEQ} ', reset: 'never' })).toEqual({ format: 'X-{SEQ}', reset: 'never' });
    expect(invoiceNumberKey(' Inv/2026/1 ')).toBe('inv/2026/1');
  });
});
