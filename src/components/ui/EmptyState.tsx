import { ReactNode } from 'react';
import { cn } from './cn';

interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** Dashed box for "nothing here yet"; plain for "no results". */
  dashed?: boolean;
  className?: string;
}

export const EmptyState = ({ icon, title, description, action, dashed = false, className }: EmptyStateProps) => (
  <div
    className={cn(
      'rounded-2xl bg-white px-4 py-10 text-center sm:py-14',
      dashed ? 'border border-dashed border-neutral-200' : 'border border-neutral-100',
      className
    )}
  >
    {icon && (
      <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-700" aria-hidden="true">
        {icon}
      </div>
    )}
    <h3 className="text-base font-semibold text-neutral-900">{title}</h3>
    {description && <p className="mt-1 text-sm text-neutral-500">{description}</p>}
    {action && <div className="mt-6 flex justify-center">{action}</div>}
  </div>
);
