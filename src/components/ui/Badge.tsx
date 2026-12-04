import { ReactNode } from 'react';
import { cn } from './cn';
import type { DisplayStatus } from '../../types/invoice';
import { statusLabel, statusStyle } from '../../utils/invoiceStatus';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  primary: 'bg-primary-50 text-primary-800 border-primary-200',
  success: 'bg-success-50 text-success-800 border-success-200',
  warning: 'bg-warning-50 text-warning-800 border-warning-200',
  danger: 'bg-danger-50 text-danger-800 border-danger-200',
  info: 'bg-info-50 text-info-800 border-info-200',
};

interface BadgeProps {
  tone?: BadgeTone;
  /** Small colored dot before the text. */
  dotClassName?: string;
  className?: string;
  children: ReactNode;
}

export const Badge = ({ tone = 'neutral', dotClassName, className, children }: BadgeProps) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold',
      TONES[tone],
      className
    )}
  >
    {dotClassName && <span className={cn('h-1.5 w-1.5 rounded-full', dotClassName)} aria-hidden="true" />}
    {children}
  </span>
);

interface StatusBadgeProps {
  status: DisplayStatus;
  /** Label language; Indonesian by default. */
  language?: string;
  className?: string;
}

/** An invoice status pill (overdue included), translated. */
export const StatusBadge = ({ status, language, className }: StatusBadgeProps) => {
  const style = statusStyle(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        style.badge,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} aria-hidden="true" />
      {statusLabel(status, language)}
    </span>
  );
};
