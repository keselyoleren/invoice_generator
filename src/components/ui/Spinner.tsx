import { Loader2 } from 'lucide-react';
import { cn } from './cn';

interface SpinnerProps {
  className?: string;
  /** Read by screen readers; omit when a visible text already says it. */
  label?: string;
}

export const Spinner = ({ className, label }: SpinnerProps) => (
  <Loader2
    className={cn('animate-spin', className ?? 'h-4 w-4')}
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  />
);

/** A centered spinner for a whole page or panel that is loading. */
export const PageSpinner = ({ label = 'Memuat' }: { label?: string }) => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <Spinner className="h-10 w-10 text-primary-700" label={label} />
  </div>
);
