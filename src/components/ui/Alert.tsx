import { ReactNode } from 'react';
import { cn } from './cn';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<AlertTone, string> = {
  info: 'border-info-200 bg-info-50 text-info-800',
  success: 'border-success-200 bg-success-50 text-success-800',
  warning: 'border-warning-200 bg-warning-50 text-warning-800',
  danger: 'border-danger-200 bg-danger-50 text-danger-700',
};

interface AlertProps {
  tone?: AlertTone;
  icon?: ReactNode;
  /**
   * `alert` for errors (announced at once), `status` for results, `note` for
   * static hints. Defaults to `alert` for danger, otherwise `status`.
   */
  role?: 'alert' | 'status' | 'note';
  className?: string;
  children: ReactNode;
}

/** A short message box: an error, a confirmation or a hint. */
export const Alert = ({ tone = 'info', icon, role, className, children }: AlertProps) => (
  <div
    role={role ?? (tone === 'danger' ? 'alert' : 'status')}
    className={cn('flex items-start gap-2 rounded-xl border px-3 py-2 text-sm', TONES[tone], className)}
  >
    {icon && <span className="mt-0.5 inline-flex shrink-0" aria-hidden="true">{icon}</span>}
    <div className="min-w-0">{children}</div>
  </div>
);
