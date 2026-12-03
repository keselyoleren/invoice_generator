import { describe, expect, it } from 'vitest';
import { formatCurrency, formatDate, shortFormatDate } from './format';

// Intl uses non-breaking spaces; normalise them for readable assertions.
const plain = (s: string) => s.replace(/\u00a0/g, ' ');

describe('formatCurrency', () => {
  it('formats IDR without decimals and with dot thousands separators', () => {
    expect(plain(formatCurrency(1_500_000, 'idr'))).toBe('Rp 1.500.000');
    expect(plain(formatCurrency(1234.56, 'idr'))).toBe('Rp 1.235');
  });

  it('formats USD with two decimals', () => {
    expect(formatCurrency(1200, 'usd')).toBe('$1,200.00');
  });

  it('defaults to IDR', () => {
    expect(plain(formatCurrency(1000))).toBe('Rp 1.000');
  });
});

describe('formatDate', () => {
  it('formats long dates per language', () => {
    expect(formatDate('2026-12-03', 'id')).toBe('3 Desember 2026');
    expect(formatDate('2026-12-03', 'en')).toBe('December 3, 2026');
  });

  it('formats short dates per language', () => {
    expect(shortFormatDate('2026-12-03', 'id')).toBe('3 Des 2026');
    expect(shortFormatDate('2026-12-03', 'en')).toBe('Dec 3, 2026');
  });
});
