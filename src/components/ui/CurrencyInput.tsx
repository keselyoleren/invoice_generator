import { ChangeEvent, forwardRef, useEffect, useRef, useState } from 'react';
import { Input, InputProps } from './Input';
import { CURRENCY_FORMAT, Currency, formatCurrencyValue, parseCurrencyText } from './currency';

export interface CurrencyInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'leading'> {
  value: number;
  onValueChange: (value: number) => void;
  currency?: Currency;
}

/**
 * Amount input that shows thousands separators while typing (1.500.000) and
 * reports a plain number. Negative amounts are not accepted.
 */
export const CurrencyInput = forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ value, onValueChange, currency = 'idr', ...rest }, ref) => {
    const [text, setText] = useState(() => formatCurrencyValue(value, currency));
    const inner = useRef<HTMLInputElement | null>(null);
    const caret = useRef<number | null>(null);

    // Follow outside changes (e.g. a reset), not our own echo.
    useEffect(() => {
      if (parseCurrencyText(text, currency).value !== value) setText(formatCurrencyValue(value, currency));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, currency]);

    // Keep the caret after the same number of digits once separators move.
    useEffect(() => {
      const el = inner.current;
      if (el && caret.current !== null && document.activeElement === el) {
        let seen = 0;
        let pos = 0;
        while (pos < text.length && seen < caret.current) {
          if (/\d/.test(text[pos])) seen++;
          pos++;
        }
        el.setSelectionRange(pos, pos);
        caret.current = null;
      }
    }, [text]);

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
      const { value: typed, selectionStart } = e.target;
      caret.current = (typed.slice(0, selectionStart ?? typed.length).match(/\d/g) || []).length;
      const parsed = parseCurrencyText(typed, currency);
      setText(parsed.text);
      onValueChange(parsed.value);
    };

    return (
      <Input
        ref={el => {
          inner.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        type="text"
        inputMode={CURRENCY_FORMAT[currency].decimals ? 'decimal' : 'numeric'}
        autoComplete="off"
        leading={<span className="text-sm font-medium text-neutral-500">{CURRENCY_FORMAT[currency].prefix}</span>}
        value={text}
        onChange={handleChange}
        placeholder="0"
        {...rest}
      />
    );
  }
);
CurrencyInput.displayName = 'CurrencyInput';
