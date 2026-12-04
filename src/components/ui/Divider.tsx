import { ReactNode } from 'react';

/** A horizontal rule with an optional centered label ("atau"). */
export const Divider = ({ label }: { label?: ReactNode }) => (
  <div className="relative" role="separator">
    <div className="absolute inset-0 flex items-center" aria-hidden="true">
      <div className="w-full border-t border-neutral-200" />
    </div>
    {label && (
      <div className="relative flex justify-center text-xs">
        <span className="bg-white px-3 font-medium text-neutral-500">{label}</span>
      </div>
    )}
  </div>
);
