/** Amount text <-> number for CurrencyInput. */

export type Currency = 'idr' | 'usd';

export const CURRENCY_FORMAT: Record<Currency, { group: string; decimal: string; decimals: number; prefix: string }> = {
  idr: { group: '.', decimal: ',', decimals: 0, prefix: 'Rp' },
  usd: { group: ',', decimal: '.', decimals: 2, prefix: '$' },
};

/** "1500000" -> "1.500.000" (IDR) or "1500000.5" -> "1,500,000.5" (USD). */
const group = (digits: string, sep: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);

/** Turns what was typed into the shown text and its number. */
export const parseCurrencyText = (text: string, currency: Currency): { text: string; value: number } => {
  const f = CURRENCY_FORMAT[currency];
  const [rawInt, ...rest] = text.split(f.decimal);
  let intPart = rawInt;
  intPart = intPart.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  let decPart = f.decimals ? rest.join('').replace(/\D/g, '').slice(0, f.decimals) : '';
  const hasDecimal = f.decimals > 0 && rest.length > 0;
  if (!intPart && !hasDecimal) return { text: '', value: 0 };
  if (!intPart) intPart = '0';
  const shown = group(intPart, f.group) + (hasDecimal ? f.decimal + decPart : '');
  decPart = decPart || '0';
  return { text: shown, value: Number(`${intPart}.${decPart}`) };
};

/** The shown text for a number. */
export const formatCurrencyValue = (value: number, currency: Currency): string => {
  if (!Number.isFinite(value) || value === 0) return '';
  const f = CURRENCY_FORMAT[currency];
  const [i, d] = Math.abs(value).toFixed(f.decimals).split('.');
  const dec = d && Number(d) !== 0 ? f.decimal + d.replace(/0+$/, '') : '';
  return group(i, f.group) + dec;
};

