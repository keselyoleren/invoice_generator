import { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from './cn';

/** A table in a scrollable card. Use with THead, TBody, Tr, Th, Td. */
export const Table = ({ className, ...rest }: HTMLAttributes<HTMLTableElement>) => (
  <div className="overflow-x-auto rounded-2xl border border-neutral-100 bg-white shadow-sm">
    <table className={cn('w-full border-collapse text-sm', className)} {...rest} />
  </div>
);

export const THead = ({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn('border-b border-neutral-100 bg-neutral-50', className)} {...rest} />
);

export const TBody = ({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={cn('divide-y divide-neutral-100', className)} {...rest} />
);

export const Tr = ({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn('transition-colors hover:bg-neutral-50/60', className)} {...rest} />
);

interface CellAlign {
  align?: 'left' | 'right' | 'center';
}

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' };

export const Th = ({ className, align = 'left', scope = 'col', ...rest }: ThHTMLAttributes<HTMLTableCellElement> & CellAlign) => (
  <th
    scope={scope}
    className={cn('px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500', ALIGN[align], className)}
    {...rest}
  />
);

export const Td = ({ className, align = 'left', ...rest }: TdHTMLAttributes<HTMLTableCellElement> & CellAlign) => (
  <td className={cn('px-4 py-3 text-neutral-700', ALIGN[align], className)} {...rest} />
);
