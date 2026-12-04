import { ReactNode } from 'react';
import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { X } from 'lucide-react';
import { cn } from './cn';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons at the bottom (right-aligned on desktop, stacked on phones). */
  footer?: ReactNode;
  /** Icon left of the title, e.g. a warning sign. */
  icon?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** `alertdialog` for confirmations that need an answer. */
  role?: 'dialog' | 'alertdialog';
  /** Hides the close (×) button; Escape and the backdrop still close unless `onClose` ignores them. */
  hideCloseButton?: boolean;
  children?: ReactNode;
}

const SIZES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };

/**
 * Accessible modal (Headless UI): focus is trapped and returned, Escape and the
 * backdrop call onClose, the page behind does not scroll. A bottom sheet on phones.
 */
export const Modal = ({
  open,
  onClose,
  title,
  description,
  footer,
  icon,
  size = 'md',
  role = 'dialog',
  hideCloseButton = false,
  children,
}: ModalProps) => (
  <Dialog open={open} onClose={onClose} role={role} className="relative z-50">
    <DialogBackdrop className="fixed inset-0 bg-neutral-900/50 backdrop-blur-[2px]" />
    <div className="fixed inset-0 flex items-end justify-center p-3 sm:items-center sm:p-4">
      <DialogPanel
        className={cn(
          'relative max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-neutral-100 bg-white p-5 shadow-xl pb-safe sm:p-6 sm:pb-6',
          SIZES[size]
        )}
      >
        <div className="flex items-start gap-3">
          {icon}
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base font-semibold text-neutral-900">{title}</DialogTitle>
            {description && (
              <Description as="div" className="mt-1 text-sm leading-relaxed text-neutral-600">
                {description}
              </Description>
            )}
          </div>
          {!hideCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="-m-1 rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </DialogPanel>
    </div>
  </Dialog>
);
