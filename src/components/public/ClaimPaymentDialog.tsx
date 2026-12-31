import { useEffect, useRef, useState } from 'react';
import { FunctionsError } from 'firebase/functions';
import { Paperclip, Send, X } from 'lucide-react';
import { Alert, Button, CurrencyInput, Field, Input, Modal, Select, Textarea } from '../ui';
import { functions } from '../../config/firebase';
import { claimProofProblem, submitPaymentClaim } from '../../services/claims';
import { CLAIM_METHODS, claimProblem, type ClaimMethod } from '../../../shared/paymentClaims';
import { todayIn } from '../../../shared/invoiceStatus';
import type { Invoice } from '../../types/invoice';

const TEXT = {
  id: {
    title: 'Konfirmasi pembayaran',
    description: (b: string) => `Beri tahu ${b || 'penjual'} bahwa Anda sudah membayar. Pembayaran dicatat setelah mereka mengeceknya.`,
    amount: 'Jumlah yang dibayar',
    date: 'Tanggal bayar',
    method: 'Cara bayar',
    methods: { transfer: 'Transfer bank', qris: 'QRIS', ewallet: 'E-wallet', other: 'Lainnya' },
    payerName: 'Nama pengirim (opsional)',
    payerHint: 'Nama di rekening atau e-wallet, agar mudah dicocokkan.',
    proof: 'Bukti transfer (opsional)',
    proofPick: 'Pilih foto atau PDF',
    proofRemove: 'Hapus bukti',
    note: 'Catatan (opsional)',
    cancel: 'Batal',
    send: 'Kirim konfirmasi',
    failed: 'Konfirmasi gagal terkirim. Coba lagi.',
  },
  en: {
    title: 'Confirm your payment',
    description: (b: string) => `Let ${b || 'the seller'} know you have paid. The payment is recorded once they have checked it.`,
    amount: 'Amount paid',
    date: 'Payment date',
    method: 'Paid by',
    methods: { transfer: 'Bank transfer', qris: 'QRIS', ewallet: 'E-wallet', other: 'Other' },
    payerName: 'Sender name (optional)',
    payerHint: 'The name on the paying account, so it is easy to match.',
    proof: 'Proof of transfer (optional)',
    proofPick: 'Choose a photo or PDF',
    proofRemove: 'Remove proof',
    note: 'Note (optional)',
    cancel: 'Cancel',
    send: 'Send confirmation',
    failed: 'The confirmation could not be sent. Please try again.',
  },
};

interface ClaimPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  token: string;
  invoice: Invoice;
  /** What is still to pay: the default amount and the most that can be claimed. */
  balance: number;
  onSent: () => void;
}

/**
 * "Saya sudah bayar" on the public link: the customer tells the business they
 * paid, how much, when and how, with a photo of the transfer if they have one.
 */
const ClaimPaymentDialog = ({ open, onClose, token, invoice, balance, onSent }: ClaimPaymentDialogProps) => {
  const english = invoice.language === 'en';
  const t = TEXT[english ? 'en' : 'id'];
  const [amount, setAmount] = useState(balance);
  const [date, setDate] = useState(() => todayIn());
  const [method, setMethod] = useState<ClaimMethod>('transfer');
  const [payerName, setPayerName] = useState('');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setAmount(balance);
    setDate(todayIn());
    setMethod('transfer');
    setPayerName('');
    setNote('');
    setProof(null);
    setError('');
  }, [open, balance]);

  const pickProof = (file: File | undefined) => {
    if (!file) return;
    const problem = claimProofProblem(file, english);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setProof(file);
  };

  const send = async () => {
    const input = {
      amount,
      date,
      method,
      ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    const problem = claimProblem(input, balance, todayIn(), english);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError('');
    try {
      await submitPaymentClaim(functions, token, input, proof);
      onSent();
    } catch (err) {
      console.error('Payment claim not sent', err);
      // The server's messages are written for customers (in Indonesian).
      setError(err instanceof FunctionsError && err.code !== 'functions/internal' && !english ? err.message : t.failed);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={sending ? () => {} : onClose}
      title={t.title}
      description={t.description(invoice.business?.name || '')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {t.cancel}
          </Button>
          <Button onClick={send} loading={sending} icon={<Send size={16} />}>
            {t.send}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label={t.amount}>
          <CurrencyInput value={amount} onValueChange={setAmount} currency={invoice.currency} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.date}>
            <Input type="date" value={date} max={todayIn()} onChange={e => setDate(e.target.value)} />
          </Field>
          <Field label={t.method}>
            <Select value={method} onChange={e => setMethod(e.target.value as ClaimMethod)}>
              {CLAIM_METHODS.map(m => (
                <option key={m} value={m}>
                  {t.methods[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t.payerName} hint={t.payerHint}>
          <Input value={payerName} onChange={e => setPayerName(e.target.value)} maxLength={120} autoComplete="name" />
        </Field>
        <div>
          <p className="mb-1 block text-sm font-medium text-neutral-700">{t.proof}</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
            className="hidden"
            data-testid="claim-proof"
            onChange={e => {
              pickProof(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {proof ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-neutral-700">
                <Paperclip size={14} className="shrink-0" aria-hidden />
                <span className="truncate">{proof.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setProof(null)}
                aria-label={t.proofRemove}
                className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
          ) : (
            <Button variant="secondary" icon={<Paperclip size={16} />} onClick={() => fileRef.current?.click()}>
              {t.proofPick}
            </Button>
          )}
        </div>
        <Field label={t.note}>
          <Textarea rows={2} value={note} onChange={e => setNote(e.target.value)} maxLength={500} />
        </Field>
      </div>
    </Modal>
  );
};

export default ClaimPaymentDialog;
