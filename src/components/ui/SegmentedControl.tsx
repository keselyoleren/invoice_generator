import { ReactNode } from 'react';
import { cn } from './cn';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group (or use labelledBy). */
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
  /** Stretch the segments over the full width. */
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/** A row of mutually exclusive buttons (aria-pressed), e.g. Form / Preview. */
export const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  disabled,
  fullWidth,
  size = 'md',
  className,
}: SegmentedControlProps<T>) => (
  <div
    role="group"
    aria-label={label}
    aria-labelledby={labelledBy}
    className={cn('inline-flex gap-1 rounded-xl border border-neutral-100 bg-neutral-100 p-1', fullWidth && 'flex w-full', className)}
  >
    {options.map(opt => {
      const active = opt.value === value;
      return (
        <button
          key={opt.value}
          type="button"
          aria-pressed={active}
          disabled={disabled || opt.disabled}
          onClick={() => onChange(opt.value)}
          className={cn(
            'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:cursor-not-allowed disabled:opacity-40',
            size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
            fullWidth && 'flex-1',
            active ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
          )}
        >
          {opt.icon && <span aria-hidden="true" className="inline-flex">{opt.icon}</span>}
          {opt.label}
        </button>
      );
    })}
  </div>
);
