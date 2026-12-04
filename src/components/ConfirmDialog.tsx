import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Modal } from './ui';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button for destructive actions such as delete. */
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks to confirm an action. Cancel has focus first; Escape cancels unless busy. */
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Ya, lanjutkan',
  cancelLabel = 'Batal',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) => (
  <Modal
    open={open}
    onClose={() => !loading && onCancel()}
    role="alertdialog"
    size="sm"
    hideCloseButton
    title={title}
    description={description}
    icon={
      destructive && (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-50 text-danger-600" aria-hidden="true">
          <AlertTriangle size={20} />
        </div>
      )
    }
    footer={
      <>
        <Button variant="secondary" onClick={onCancel} disabled={loading} data-autofocus>
          {cancelLabel}
        </Button>
        <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </>
    }
  />
);

export default ConfirmDialog;
