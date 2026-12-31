import { useEffect, useId, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { Button, CurrencyInput, Field, Input, Modal, Select, Textarea } from '../ui';
import { db, storage } from '../../config/firebase';
import { useToast } from '../../context/ToastContext';
import { proofProblem, recordPayment } from '../../services/payments';
import { PAYMENT_METHODS, type PaymentMethod } from '../../../shared/payments';
import { todayIn } from '../../../shared/invoiceStatus';
import { formatCurrency } from '../../utils/format';
import { paymentMethodLabel } from '../../utils/payments';
import type { Invoice } from '../../types/invoice';

interface Props {
  open: boolean;
  onClose: () => void;
  invoice: Invoice;
  /** What is still to be paid: the suggested amount. */
  balance: number;
  orgId: string;
  uid: string;
}

/** Records one payment of an invoice: amount, date, method, note and an optional proof. */
const RecordPaymentDialog = ({ open, onClose, invoice, balance, orgId, uid }: Props) => {
  const { showToast } = useToast();
  const proofId = useId();
  const [amount, setAmount] = useState(balance);
  const [date, setDate] = useState(todayIn());
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState<{ amount?: string; date?: string; proof?: string }>({});
  const [saving, setSaving] = useState(false);

  // Each time it opens: the balance, today, no file.
  useEffect(() => {
    if (!open) return;
    setAmount(balance);
    setDate(todayIn());
    setMethod('transfer');
    setNote('');
    setProof(null);
    setError({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pickProof = (file: File | undefined) => {
    if (!file) return;
    const problem = proofProblem(file);
    setError(e => ({ ...e, proof: problem ?? undefined }));
    setProof(problem ? null : file);
  };

  const save = async () => {
    const problems = {
      amount: !(amount > 0) ? 'Isi nominal pembayaran.' : undefined,
      date: !/^\d{4}-\d{2}-\d{2}$/.test(date) ? 'Isi tanggal pembayaran.' : undefined,
    };
    setError(e => ({ ...e, ...problems }));
    if (problems.amount || problems.date) return;
    setSaving(true);
    try {
      await recordPayment(db, storage, orgId, invoice.id, uid, { amount, date, method, note }, proof);
      showToast(amount >= balance ? 'Pembayaran dicatat, invoice lunas' : 'Pembayaran dicatat', 'success');
      onClose();
    } catch (err) {
      console.error('Failed to record the payment', err);
      showToast(err instanceof Error && err.message.startsWith('Bukti') ? err.message : 'Pembayaran gagal dicatat. Coba lagi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="Catat pembayaran"
      description={`Sisa tagihan ${formatCurrency(balance, invoice.currency)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button onClick={save} loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field
          label="Nominal"
          error={error.amount}
          hint={amount > balance ? 'Melebihi sisa tagihan: kelebihannya tetap tercatat.' : undefined}
        >
          <CurrencyInput value={amount} onValueChange={setAmount} currency={invoice.currency} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal" error={error.date}>
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
          </Field>
          <Field label="Metode">
            <Select value={method} onChange={e => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map(m => (
                <option key={m} value={m}>
                  {paymentMethodLabel(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Catatan" hint="Opsional, mis. cicilan ke-2.">
          <Textarea rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-medium text-neutral-700" id={`${proofId}-label`}>
            Bukti pembayaran
          </p>
          {proof ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-neutral-800">
                <Paperclip size={14} aria-hidden className="shrink-0" />
                <span className="truncate">{proof.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setProof(null)}
                aria-label="Hapus file bukti"
                className="rounded p-1 text-neutral-500 hover:bg-neutral-100"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <label
              htmlFor={proofId}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-neutral-300 px-3 py-2.5 text-sm text-neutral-600 hover:border-neutral-400"
            >
              <Paperclip size={14} aria-hidden /> Lampirkan gambar atau PDF (maks. 5 MB)
            </label>
          )}
          <input
            id={proofId}
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            aria-labelledby={`${proofId}-label`}
            onChange={e => {
              pickProof(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {error.proof && <p className="mt-1 text-xs text-danger-600">{error.proof}</p>}
        </div>
      </div>
    </Modal>
  );
};

export default RecordPaymentDialog;
