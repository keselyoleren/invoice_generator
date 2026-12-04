import { cn } from './cn';

/** Class names shared by components (kept apart from them for fast refresh). */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary-700 text-white shadow-sm hover:bg-primary-800',
  secondary: 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50',
  ghost: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
  danger: 'bg-danger-600 text-white shadow-sm hover:bg-danger-700',
  success: 'bg-success-600 text-white shadow-sm hover:bg-success-700',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'gap-1.5 rounded-lg px-3 py-1.5 text-xs',
  md: 'gap-2 rounded-xl px-4 py-2.5 text-sm',
  lg: 'gap-2 rounded-xl px-6 py-3 text-sm',
  icon: 'rounded-lg p-2',
};

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

/** Classes of a button, for elements that look like one (links). */
export const buttonClasses = ({ variant = 'primary', size = 'md', fullWidth, className }: ButtonStyleOptions = {}) =>
  cn(
    'inline-flex shrink-0 items-center justify-center font-semibold transition active:scale-[0.98]',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2',
    'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
    VARIANTS[variant],
    SIZES[size],
    fullWidth && 'w-full',
    className
  );

/** Shared look of text-like controls (Input, Textarea, Select, CurrencyInput). */
export const controlClasses = (invalid?: boolean, className?: string) =>
  cn(
    'block w-full rounded-xl border bg-white px-3 py-2.5 text-base text-neutral-900 shadow-sm outline-none transition sm:text-sm',
    'placeholder:text-neutral-400 focus:border-primary-600 focus:ring-2 focus:ring-primary-600/30',
    'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-500',
    invalid ? 'border-danger-500' : 'border-neutral-300',
    className
  );

export const labelClasses = 'block text-sm font-medium text-neutral-700';

