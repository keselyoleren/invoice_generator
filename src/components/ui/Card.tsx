import { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Inner spacing; `none` for content that sets its own (tables, lists). */
  padding?: 'none' | 'sm' | 'md';
}

const PADDING = { none: '', sm: 'p-3 sm:p-4', md: 'p-4 sm:p-6' };

export const Card = ({ padding = 'md', className, ...rest }: CardProps) => (
  <div className={cn('rounded-2xl border border-neutral-100 bg-white shadow-sm', PADDING[padding], className)} {...rest} />
);

interface CardHeaderProps {
  title: ReactNode;
  /** id of the heading, for aria-labelledby on the surrounding section. */
  titleId?: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Title row of a card or section. */
export const CardHeader = ({ title, titleId, description, icon, action, className }: CardHeaderProps) => (
  <div className={cn('mb-4 flex items-start gap-3', className)}>
    {icon && (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700" aria-hidden="true">
        {icon}
      </div>
    )}
    <div className="min-w-0 flex-1">
      <h2 id={titleId} className="text-base font-semibold text-neutral-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-neutral-500">{description}</p>}
    </div>
    {action}
  </div>
);
