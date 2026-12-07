import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, CheckCircle2, Copy, Download, Eye, Pencil, Send, Trash2 } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import type { DropdownItem } from '../components/ui';
import { useInvoices } from '../context/InvoiceContext';
import { useOrg } from '../context/OrgContext';
import { useToast } from '../context/ToastContext';
import { ROUTES } from '../config/navigation';
import { normalizeStatus } from '../../shared/invoiceStatus';
import { canRemind } from '../utils/reminders';
import type { NewInvoiceState } from '../utils/invoicePrefill';
import type { Invoice } from '../types/invoice';

/**
 * What can be done with invoices, shared by the list and the invoice page:
 * the "⋯" menu items, deleting (with confirmation) and marking paid in bulk.
 * Render `dialog` once.
 */
export const useInvoiceActions = () => {
  const navigate = useNavigate();
  const { invoices, deleteInvoice, markInvoicePaid } = useInvoices();
  const { role } = useOrg();
  const { showToast } = useToast();
  const [pending, setPending] = useState<Invoice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const afterDelete = useRef<((ids: string[]) => void) | undefined>(undefined);
  const canDelete = role === 'owner' || role === 'admin';
  const canEdit = canDelete || role === 'staff';

  const isOpenDp = (inv: Invoice) =>
    normalizeStatus(inv.status) === 'partially_paid' &&
    !invoices.some(i => i.parentInvoiceId === inv.id && i.invoiceType === 'pelunasan');

  const startNew = (state: NewInvoiceState) => navigate(ROUTES.newInvoice, { state });

  const menuItems = (
    inv: Invoice,
    options: { omit?: ('view' | 'edit' | 'download' | 'send')[]; afterDelete?: (ids: string[]) => void } = {}
  ): DropdownItem[] => {
    const omit = new Set(options.omit);
    const items: DropdownItem[] = [];
    if (!omit.has('view')) items.push({ label: 'Lihat', icon: <Eye size={16} />, onSelect: () => navigate(ROUTES.invoice(inv.id)) });
    if (!omit.has('edit')) items.push({ label: 'Edit', icon: <Pencil size={16} />, onSelect: () => navigate(ROUTES.editInvoice(inv.id)) });
    if (!omit.has('send') && canEdit && normalizeStatus(inv.status) !== 'void') {
      items.push({ label: 'Kirim WA / Email', icon: <Send size={16} />, onSelect: () => navigate(ROUTES.invoice(inv.id), { state: { send: 'whatsapp' } }) });
    }
    if (canEdit && canRemind(inv)) {
      items.push({ label: 'Ingatkan pembayaran', icon: <BellRing size={16} />, onSelect: () => navigate(ROUTES.invoice(inv.id), { state: { send: 'reminder' } }) });
    }
    items.push({ label: 'Duplikat', icon: <Copy size={16} />, onSelect: () => startNew({ duplicateOf: inv }) });
    if (!omit.has('download')) {
      items.push({ label: 'Download PDF', icon: <Download size={16} />, onSelect: () => navigate(ROUTES.invoice(inv.id), { state: { download: true } }) });
    }
    if (isOpenDp(inv)) {
      items.push({ label: 'Buat pelunasan', icon: <CheckCircle2 size={16} />, onSelect: () => startNew({ parentInvoice: inv }) });
    }
    if (canDelete) {
      items.push({
        label: 'Hapus',
        icon: <Trash2 size={16} />,
        danger: true,
        separated: true,
        onSelect: () => {
          afterDelete.current = options.afterDelete;
          setPending([inv]);
        },
      });
    }
    return items;
  };

  const confirmDelete = async () => {
    if (!pending) return;
    setBusy(true);
    const results = await Promise.allSettled(pending.map(inv => deleteInvoice(inv.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    setBusy(false);
    setPending(null);
    if (failed) showToast(`${failed} invoice gagal dihapus`, 'error');
    else showToast(pending.length === 1 ? 'Invoice berhasil dihapus' : `${pending.length} invoice dihapus`, 'success');
    afterDelete.current?.(pending.filter((_, i) => results[i].status === 'fulfilled').map(inv => inv.id));
  };

  /**
   * Marks open invoices as paid, recording what each still had to receive as a
   * payment; returns how many were changed. One after another: a settlement
   * invoice and its DP invoice may both be in the list.
   */
  const markPaid = async (list: Invoice[]) => {
    const open = list.filter(inv => ['sent', 'partially_paid', 'draft'].includes(normalizeStatus(inv.status)));
    const results: PromiseSettledResult<void>[] = [];
    for (const inv of open) {
      results.push(await markInvoicePaid(inv.id).then(
        () => ({ status: 'fulfilled', value: undefined }) as const,
        (reason: unknown) => ({ status: 'rejected', reason }) as const
      ));
    }
    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed) showToast(`${failed} invoice gagal diubah`, 'error');
    else showToast(open.length ? `${open.length} invoice ditandai lunas` : 'Tidak ada invoice yang belum lunas', open.length ? 'success' : 'info');
    return open.length - failed;
  };

  const count = pending?.length ?? 0;
  const dialog = (
    <ConfirmDialog
      open={!!pending}
      destructive
      title={count > 1 ? `Hapus ${count} invoice?` : 'Hapus invoice?'}
      description={
        pending &&
        (count === 1 ? (
          <>
            Invoice <span className="font-semibold text-neutral-900">#{pending[0].invoiceNumber}</span>
            {pending[0].customer?.name && <> untuk {pending[0].customer.name}</>} akan dihapus permanen dan tidak bisa dikembalikan.
          </>
        ) : (
          <>{count} invoice akan dihapus permanen dan tidak bisa dikembalikan.</>
        ))
      }
      confirmLabel="Hapus"
      loading={busy}
      onConfirm={confirmDelete}
      onCancel={() => setPending(null)}
    />
  );

  return {
    menuItems,
    dialog,
    canDelete,
    isOpenDp,
    requestDelete: (list: Invoice[], after?: (ids: string[]) => void) => {
      afterDelete.current = after;
      setPending(list);
    },
    markPaid,
    startNew,
  };
};
