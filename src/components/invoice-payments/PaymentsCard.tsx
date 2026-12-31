import { useEffect, useState } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog';
import RecordPaymentDialog from './RecordPaymentDialog';
import { Button, Card } from '../ui';
import { db, storage } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { useToast } from '../../context/ToastContext';
import { removePayment } from '../../services/invoices';
import { proofUrl, subscribePayments } from '../../services/payments';
import { normalizeStatus } from '../../../shared/invoiceStatus';
import { formatCurrency, formatDate } from '../../utils/format';
import { invoiceBalance, paymentMethodLabel } from '../../utils/payments';
import type { Invoice, InvoicePayment } from '../../types/invoice';

const SOURCE_NOTES: Record<string, string> = {
  down_payment: 'Uang muka',
  mark_paid: 'Ditandai lunas',
  settlement: 'Pelunasan',
};

/**
 * Payments received for an invoice (F5-05): the list, recording one (with a
 * proof of payment) and removing one. The invoice's paid amount, balance and
 * status are saved together with each payment.
 */
const PaymentsCard = ({ invoice }: { invoice: Invoice }) => {
  const { user } = useAuth();
  const { orgId, role } = useOrg();
  const { showToast } = useToast();
  const [payments, setPayments] = useState<InvoicePayment[] | null>(null);
  const [recording, setRecording] = useState(false);
  const [removing, setRemoving] = useState<InvoicePayment | null>(null);
  const [busy, setBusy] = useState(false);

  const canRecord = role === 'owner' || role === 'admin' || role === 'staff';
  const canRemove = (p: InvoicePayment) => role === 'owner' || role === 'admin' || (role === 'staff' && p.createdBy === user?.uid);
  const status = normalizeStatus(invoice.status);
  const balance = invoiceBalance(invoice);
  const money = (n: number) => formatCurrency(n, invoice.currency);

  useEffect(() => {
    if (!orgId) return;
    return subscribePayments(db, orgId, invoice.id, setPayments, error => {
      console.error('Failed to load payments', error);
      setPayments([]);
    });
  }, [orgId, invoice.id]);

  const openProof = async (p: InvoicePayment) => {
    if (!p.proofPath) return;
    // Opened before the link is known, so the browser does not block it as a pop-up.
    const tab = window.open('', '_blank');
    try {
      const url = await proofUrl(storage, p.proofPath);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (error) {
      tab?.close();
      console.error('Failed to open the proof of payment', error);
      showToast('Bukti pembayaran tidak bisa dibuka.', 'error');
    }
  };

  const confirmRemove = async () => {
    if (!removing || !orgId || !user) return;
    setBusy(true);
    try {
      await removePayment(db, orgId, user.uid, invoice.id, removing.id);
      showToast('Pembayaran dihapus', 'success');
      setRemoving(null);
    } catch (error) {
      console.error('Failed to remove the payment', error);
      showToast('Pembayaran gagal dihapus.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const canAdd = canRecord && status !== 'void' && status !== 'draft' && balance > 0;

  return (
    <Card padding="sm" className="sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-900">Pembayaran</h2>
        {canAdd && (
          <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setRecording(true)}>
            Catat
          </Button>
        )}
      </div>

      {payments === null ? (
        <p className="text-sm text-neutral-500">Memuat…</p>
      ) : payments.length === 0 ? (
        <p className="text-sm text-neutral-500">
          {status === 'draft'
            ? 'Kirim invoice ini dulu untuk mencatat pembayaran.'
            : status === 'void'
              ? 'Invoice ini dibatalkan.'
              : 'Belum ada pembayaran tercatat. Catat setiap cicilan di sini; statusnya ikut berubah.'}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-100 text-sm" aria-label="Daftar pembayaran">
          {payments.map(p => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-semibold tabular-nums text-neutral-900">{money(p.amount)}</p>
                <p className="text-xs text-neutral-500">
                  {formatDate(p.date, 'id')} · {paymentMethodLabel(p.method)}
                </p>
                {(p.note || (p.source && SOURCE_NOTES[p.source])) && (
                  <p className="mt-0.5 break-words text-xs text-neutral-600">{p.note || SOURCE_NOTES[p.source ?? '']}</p>
                )}
                {p.proofPath && (
                  <button
                    type="button"
                    onClick={() => openProof(p)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline"
                  >
                    <FileText size={12} aria-hidden /> Lihat bukti
                  </button>
                )}
              </div>
              {canRemove(p) && (
                <button
                  type="button"
                  onClick={() => setRemoving(p)}
                  aria-label={`Hapus pembayaran ${money(p.amount)} tanggal ${formatDate(p.date, 'id')}`}
                  className="rounded-lg p-1.5 text-neutral-400 hover:bg-danger-50 hover:text-danger-600"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canRecord && orgId && user && (
        <RecordPaymentDialog
          open={recording}
          onClose={() => setRecording(false)}
          invoice={invoice}
          balance={balance}
          orgId={orgId}
          uid={user.uid}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        destructive
        title="Hapus pembayaran?"
        description={
          removing && (
            <>
              Pembayaran {money(removing.amount)} tanggal {formatDate(removing.date, 'id')}
              {removing.proofPath ? ' beserta buktinya' : ''} akan dihapus. Sisa tagihan dan status invoice ikut disesuaikan.
            </>
          )
        }
        confirmLabel="Hapus"
        loading={busy}
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
};

export default PaymentsCard;
