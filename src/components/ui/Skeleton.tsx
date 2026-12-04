import { cn } from './cn';

/** A placeholder block shown while content loads. */
export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn('animate-pulse rounded-lg bg-neutral-200/70', className ?? 'h-4 w-full')} aria-hidden="true" />
);
