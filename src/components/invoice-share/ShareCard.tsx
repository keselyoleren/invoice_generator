import { useState } from 'react';
import { BellRing, Check, Copy, ExternalLink, Eye, Link2, Mail, MessageCircle, MoreHorizontal, RefreshCw, Unlink } from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog';
import { Button, Card, Dropdown } from '../ui';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useInvoices } from '../../context/InvoiceContext';
import { useOrg } from '../../context/OrgContext';
import { useToast } from '../../context/ToastContext';
import { generatePublicToken, logDelivery, publicInvoiceUrl } from '../../services/sharing';
import { formatDateTime } from '../../utils/format';
import type { Invoice, InvoiceDelivery } from '../../types/invoice';
import type { SendChannel, SendPurpose } from './SendDialog';
import { canRemind } from '../../utils/reminders';

const CHANNEL_LABEL: Record<InvoiceDelivery['channel'], string> = { whatsapp: 'WhatsApp', email: 'Email', link: 'Link disalin' };

const deliveryText = (d: InvoiceDelivery) => {
  if (d.channel === 'link') return 'Link disalin';
  if (d.channel === 'whatsapp') {
    const what = d.purpose === 'reminder' ? 'Pengingat WhatsApp' : 'WhatsApp';
    return d.to ? `${what} ke +${d.to}` : `${what} (pilih kontak)`;
  }
  if (d.status === 'failed') return `Email ke ${d.to} gagal`;
  return `Email ke ${d.to}${d.simulated ? ' (emulator)' : ''}`;
};

interface ShareCardProps {
  invoice: Invoice;
  onSend: (channel: SendChannel, purpose?: SendPurpose) => void;
  /** The invoice's sending log, newest first; null while loading. */
  deliveries: InvoiceDelivery[] | null;
}

/**
 * The invoice's public link and sending (F5-03, F5-04): make, copy, replace
 * or turn off the link; send by WhatsApp or email; remind the customer to pay
 * what is still owed; see when the customer opened it and what was sent.
 */
const ShareCard = ({ invoice, onSend, deliveries }: ShareCardProps) => {
  const { user } = useAuth();
  const { orgId, role } = useOrg();
  const { setInvoiceFields } = useInvoices();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'regenerate' | 'revoke' | null>(null);
  const canShare = role === 'owner' || role === 'admin' || role === 'staff';
  const link = invoice.publicToken ? publicInvoiceUrl(invoice.publicToken) : '';

  const setToken = async (token: string | null, done: string) => {
    setBusy(true);
    try {
      await setInvoiceFields(invoice.id, { publicToken: token });
      showToast(done, 'success');
    } catch (error) {
      console.error('Failed to change the public link', error);
      showToast('Gagal mengubah link. Coba lagi.', 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      if (orgId && user) logDelivery(db, orgId, invoice.id, user.uid, { channel: 'link', to: '', status: 'copied' }).catch(() => {});
    } catch {
      showToast('Tidak bisa menyalin otomatis. Salin link secara manual.', 'error');
    }
  };

  return (
    <Card padding="sm" className="sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-900">Bagikan & kirim</h2>
        {link && canShare && (
          <Dropdown
            label="Pengaturan link"
            trigger={<MoreHorizontal size={16} aria-hidden />}
            triggerClassName="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
            items={[
              { label: 'Buat link baru', icon: <RefreshCw size={16} />, onSelect: () => setConfirm('regenerate') },
              { label: 'Matikan link', icon: <Unlink size={16} />, danger: true, onSelect: () => setConfirm('revoke') },
            ]}
          />
        )}
      </div>

      {link ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              readOnly
              value={link}
              aria-label="Link invoice publik"
              onFocus={e => e.target.select()}
              className="min-w-0 flex-1 truncate rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-700"
            />
            <Button size="sm" variant="secondary" onClick={copy} icon={copied ? <Check size={14} /> : <Copy size={14} />} aria-label="Salin link">
              {copied ? 'Tersalin' : 'Salin'}
            </Button>
          </div>
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline">
            <ExternalLink size={12} aria-hidden /> Buka seperti pelanggan
          </a>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-neutral-200 p-3 text-sm text-neutral-600">
          <p>Buat link agar pelanggan bisa melihat dan mengunduh invoice tanpa login.</p>
          {canShare && (
            <Button
              size="sm"
              variant="secondary"
              className="mt-2"
              loading={busy}
              icon={<Link2 size={14} />}
              onClick={() => setToken(generatePublicToken(), 'Link invoice dibuat.')}
            >
              Buat link
            </Button>
          )}
        </div>
      )}

      <p className="mt-3 flex items-center gap-1.5 text-xs text-neutral-600">
        <Eye size={14} aria-hidden className={invoice.viewedAt ? 'text-primary-700' : 'text-neutral-400'} />
        {invoice.viewedAt
          ? `Dilihat pelanggan ${invoice.viewCount && invoice.viewCount > 1 ? `${invoice.viewCount}× · terakhir ` : ''}${formatDateTime(invoice.lastViewedAt || invoice.viewedAt)}`
          : 'Belum dilihat pelanggan'}
      </p>

      {canShare && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button size="sm" variant="secondary" icon={<MessageCircle size={14} />} onClick={() => onSend('whatsapp')}>
            WhatsApp
          </Button>
          <Button size="sm" variant="secondary" icon={<Mail size={14} />} onClick={() => onSend('email')}>
            Email
          </Button>
          {canRemind(invoice) && (
            <Button size="sm" variant="secondary" className="col-span-2" icon={<BellRing size={14} />} onClick={() => onSend('whatsapp', 'reminder')}>
              Ingatkan pembayaran
            </Button>
          )}
        </div>
      )}

      {deliveries && deliveries.length > 0 && (
        <div className="mt-4 border-t border-neutral-100 pt-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Riwayat pengiriman</h3>
          <ul className="space-y-1.5">
            {deliveries.slice(0, 5).map(d => (
              <li key={d.id} className="flex items-start justify-between gap-2 text-xs">
                <span className={d.status === 'failed' ? 'text-danger-700' : 'text-neutral-700'} title={CHANNEL_LABEL[d.channel]}>
                  {deliveryText(d)}
                </span>
                <span className="shrink-0 text-neutral-400">{formatDateTime(d.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={confirm !== null}
        destructive={confirm === 'revoke'}
        title={confirm === 'revoke' ? 'Matikan link invoice?' : 'Buat link baru?'}
        description={
          confirm === 'revoke'
            ? 'Link yang sudah dikirim tidak bisa dibuka lagi. Anda bisa membuat link baru kapan saja.'
            : 'Link lama berhenti berfungsi. Kirim ulang link baru ke pelanggan.'
        }
        confirmLabel={confirm === 'revoke' ? 'Matikan' : 'Buat link baru'}
        loading={busy}
        onConfirm={() => (confirm === 'revoke' ? setToken(null, 'Link dimatikan.') : setToken(generatePublicToken(), 'Link baru dibuat.'))}
        onCancel={() => setConfirm(null)}
      />
    </Card>
  );
};

export default ShareCard;
