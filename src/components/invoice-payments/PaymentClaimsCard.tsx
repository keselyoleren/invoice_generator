import { useEffect, useState } from 'react';
import { BadgeCheck, Check, FileText, X } from 'lucide-react';
import { Button, Card } from '../ui';
import { db, functions, storage } from '../../config/firebase';
import { useOrg } from '../../context/OrgContext';
import { useToast } from '../../context/ToastContext';
import { resolvePaymentClaim, subscribePendingClaims } from '../../services/claims';
import { proofUrl } from '../../services/payments';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';
import { paymentMethodLabel } from '../../utils/payments';
import type { Invoice, PaymentClaim } from '../../types/invoice';

/**
 * Customers' "Saya sudah bayar" claims for an invoice, waiting to be checked
 * against the bank statement: accept one (it becomes a payment with its
 * proof) or reject it. Shown only while there are some.
 */
const PaymentClaimsCard = ({ invoice }: { invoice: Invoice }) => {
  const { orgId, role } = useOrg();
  const { showToast } = useToast();
  const [claims, setClaims] = useState<PaymentClaim[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const canResolve = role === 'owner' || role === 'admin' || role === 'staff';
  const money = (n: number) => formatCurrency(n, invoice.currency);

  useEffect(() => {
    if (!orgId) return;
    return subscribePendingClaims(db, orgId, invoice.id, setClaims, error => {
      console.error('Failed to load payment claims', error);
      setClaims([]);
    });
  }, [orgId, invoice.id]);

  if (claims.length === 0) return null;

  const openProof = async (claim: PaymentClaim) => {
    if (!claim.proofPath) return;
    // Opened before the link is known, so the browser does not block it as a pop-up.
    const tab = window.open('', '_blank');
    try {
      const url = await proofUrl(storage, claim.proofPath);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (error) {
      tab?.close();
      console.error('Failed to open the proof of a claim', error);
      showToast('Bukti transfer tidak bisa dibuka.', 'error');
    }
  };

  const resolve = async (claim: PaymentClaim, accept: boolean) => {
    if (!orgId) return;
    setBusy(`${claim.id}:${accept ? 'accept' : 'reject'}`);
    try {
      await resolvePaymentClaim(functions, orgId, invoice.id, claim.id, accept);
      showToast(accept ? `Pembayaran ${money(claim.amount)} dicatat` : 'Konfirmasi ditolak', 'success');
    } catch (error) {
      console.error('Failed to resolve the payment claim', error);
      showToast(error instanceof Error && error.message ? error.message : 'Gagal memproses konfirmasi.', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card padding="sm" className="border-warning-200 bg-warning-50/60 sm:p-5" aria-labelledby="claims-title">
      <div className="mb-3 flex items-center gap-2">
        <BadgeCheck size={18} className="text-warning-700" aria-hidden />
        <h2 id="claims-title" className="text-sm font-semibold text-neutral-900">
          Menunggu konfirmasi ({claims.length})
        </h2>
      </div>
      <p className="mb-3 text-xs text-neutral-600">
        Pelanggan bilang sudah membayar. Cek mutasi rekening Anda, lalu konfirmasi agar tercatat sebagai pembayaran.
      </p>
      <ul className="space-y-2" aria-label="Konfirmasi pembayaran dari pelanggan">
        {claims.map(c => (
          <li key={c.id} className="rounded-xl border border-neutral-200 bg-white p-3 text-sm">
            <p className="font-semibold tabular-nums text-neutral-900">{money(c.amount)}</p>
            <p className="text-xs text-neutral-500">
              {formatDate(c.date, 'id')} · {paymentMethodLabel(c.method)}
              {c.payerName && <> · a.n. {c.payerName}</>}
            </p>
            {c.note && <p className="mt-0.5 break-words text-xs text-neutral-600">{c.note}</p>}
            <p className="mt-0.5 text-[11px] text-neutral-400">Dikirim {formatDateTime(c.createdAt)}</p>
            {c.proofPath ? (
              <button
                type="button"
                onClick={() => openProof(c)}
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline"
              >
                <FileText size={12} aria-hidden /> Lihat bukti transfer
              </button>
            ) : (
              <p className="mt-1 text-xs text-neutral-500">Tanpa bukti transfer.</p>
            )}
            {canResolve && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  icon={<Check size={14} />}
                  loading={busy === `${c.id}:accept`}
                  disabled={!!busy}
                  onClick={() => resolve(c, true)}
                >
                  Konfirmasi
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<X size={14} />}
                  loading={busy === `${c.id}:reject`}
                  disabled={!!busy}
                  onClick={() => resolve(c, false)}
                >
                  Tolak
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default PaymentClaimsCard;
