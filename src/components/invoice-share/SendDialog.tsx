import { useEffect, useState } from 'react';
import { BellRing, Mail, MessageCircle, Send } from 'lucide-react';
import { Alert, Button, Field, Input, Modal, SegmentedControl, Textarea } from '../ui';
import { db, functions } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useInvoices } from '../../context/InvoiceContext';
import { useOrg } from '../../context/OrgContext';
import { useToast } from '../../context/ToastContext';
import { generatePublicToken, logDelivery, publicInvoiceUrl, sendInvoiceEmail } from '../../services/sharing';
import { messageTemplatesFor, messageVars, renderMessage } from '../../utils/messages';
import { canRemind, daysAgoLabel } from '../../utils/reminders';
import { invoiceBalance } from '../../utils/payments';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { whatsappNumber, whatsappUrl } from '../../utils/phone';
import { isEmail } from '../../../shared/emailMessage';
import { normalizeStatus } from '../../../shared/invoiceStatus';
import type { Invoice } from '../../types/invoice';

export type SendChannel = 'whatsapp' | 'email';
/** What the dialog sends: the invoice itself, or a reminder to pay what is still owed. */
export type SendPurpose = 'invoice' | 'reminder';

interface SendDialogProps {
  open: boolean;
  onClose: () => void;
  invoice: Invoice;
  initialChannel?: SendChannel;
  /** The invoice PDF as base64, for the email attachment. */
  pdfBase64: () => Promise<string>;
  pdfFilename: string;
  purpose?: SendPurpose;
  /** When the last reminder for this invoice was sent (ISO), to avoid chasing twice in a day. */
  lastReminderAt?: string;
}

const errorMessage = (error: unknown) => {
  const message = (error as { message?: string })?.message;
  return message && !/^(internal|INTERNAL)$/.test(message) ? message : 'Email gagal dikirim. Coba lagi.';
};

/**
 * A payment reminder (purpose "reminder") is always WhatsApp: it opens in the
 * user's own WhatsApp, so the customer gets it from a number they know, and
 * costs nothing to send. It is logged as a reminder and leaves the status alone.
 *
 * Sends an invoice (F5-04): over WhatsApp (opens wa.me with the message, the
 * user presses send there) or by email (sent by the server, PDF attached).
 * Both include the public link, which is made here if the invoice has none.
 * A draft becomes sent.
 */
const SendDialog = ({
  open,
  onClose,
  invoice,
  initialChannel = 'whatsapp',
  pdfBase64,
  pdfFilename,
  purpose = 'invoice',
  lastReminderAt,
}: SendDialogProps) => {
  const { user } = useAuth();
  const { orgId, organization } = useOrg();
  const { setInvoiceFields, setInvoiceStatus } = useInvoices();
  const { showToast } = useToast();
  const [channel, setChannel] = useState<SendChannel>(initialChannel);
  const [token, setToken] = useState('');
  const [phone, setPhone] = useState('');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attach, setAttach] = useState(true);
  const [sending, setSending] = useState(false);
  const [emailError, setEmailError] = useState('');

  const language = invoice.language === 'en' ? 'en' : 'id';
  const templates = messageTemplatesFor(organization?.messages, language);
  const isVoid = normalizeStatus(invoice.status) === 'void';
  const isReminder = purpose === 'reminder';
  const remindable = canRemind(invoice);
  const whatsappTemplate = isReminder ? templates.reminder : templates.whatsapp;

  // Fresh texts each time the dialog opens. The link uses the invoice's token,
  // or a new one that is saved only when something is actually sent.
  useEffect(() => {
    if (!open) return;
    const t = invoice.publicToken || generatePublicToken();
    const vars = messageVars(invoice, publicInvoiceUrl(t));
    setToken(t);
    const start = isReminder ? 'whatsapp' : initialChannel;
    setChannel(start);
    setPhone(invoice.customer?.phone || '');
    setTo(invoice.customer?.email || '');
    setSubject(renderMessage(templates.emailSubject, vars));
    setMessage(renderMessage(start === 'email' ? templates.emailBody : whatsappTemplate, vars));
    setEmailError('');
    setAttach(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const switchChannel = (next: SendChannel) => {
    setChannel(next);
    const vars = messageVars(invoice, publicInvoiceUrl(token));
    setMessage(renderMessage(next === 'email' ? templates.emailBody : whatsappTemplate, vars));
  };

  /** Saves the link (if new) and marks a draft as sent; after the message went out. */
  const afterSending = async () => {
    const tasks: Promise<unknown>[] = [];
    if (!invoice.publicToken) tasks.push(setInvoiceFields(invoice.id, { publicToken: token }));
    if (!isReminder && normalizeStatus(invoice.status) === 'draft') tasks.push(setInvoiceStatus(invoice.id, 'sent'));
    await Promise.all(tasks);
  };

  const sendWhatsapp = async () => {
    // Opened right away, inside the click: browsers block windows opened later.
    window.open(whatsappUrl(phone, message), '_blank', 'noopener,noreferrer');
    onClose();
    try {
      await afterSending();
      if (orgId && user) {
        await logDelivery(db, orgId, invoice.id, user.uid, {
          channel: 'whatsapp',
          to: whatsappNumber(phone),
          status: 'opened',
          ...(isReminder ? { purpose: 'reminder' as const } : {}),
        });
      }
    } catch (error) {
      console.error('Failed to record the WhatsApp send', error);
      showToast('WhatsApp dibuka, tapi link atau riwayat gagal disimpan.', 'error');
    }
  };

  const sendEmail = async () => {
    if (!isEmail(to.trim())) {
      setEmailError('Isi alamat email yang valid.');
      return;
    }
    if (!orgId) return;
    setSending(true);
    try {
      // The link must exist before the email arrives.
      if (!invoice.publicToken) await setInvoiceFields(invoice.id, { publicToken: token });
      const attachment = attach ? { filename: pdfFilename, contentBase64: await pdfBase64() } : null;
      const result = await sendInvoiceEmail(functions, {
        orgId,
        invoiceId: invoice.id,
        to: to.trim(),
        subject: subject.trim(),
        message,
        link: publicInvoiceUrl(token),
        attachment,
      });
      showToast(result.simulated ? 'Mode emulator: email hanya dicatat, tidak benar-benar dikirim.' : `Email terkirim ke ${to.trim()}.`, 'success');
      onClose();
    } catch (error) {
      console.error('Failed to send email', error);
      showToast(errorMessage(error), 'error');
    } finally {
      setSending(false);
    }
  };

  const draftNote = !isReminder && normalizeStatus(invoice.status) === 'draft' && (
    <p className="text-xs text-neutral-500">Status invoice akan berubah dari Draf menjadi Terkirim.</p>
  );

  return (
    <Modal
      open={open}
      onClose={sending ? () => {} : onClose}
      size="lg"
      title={isReminder ? `Ingatkan pembayaran ${invoice.invoiceNumber}` : `Kirim invoice ${invoice.invoiceNumber}`}
      description={
        isReminder
          ? 'Pesan dibuka di WhatsApp Anda sendiri, jadi pelanggan menerimanya dari nomor yang sudah mereka kenal.'
          : 'Pesan berisi link agar pelanggan bisa melihat dan mengunduh invoice tanpa login.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Batal
          </Button>
          {channel === 'whatsapp' ? (
            <Button
              onClick={sendWhatsapp}
              icon={isReminder ? <BellRing size={16} /> : <MessageCircle size={16} />}
              disabled={isVoid || !message.trim() || (isReminder && !remindable)}
            >
              Buka WhatsApp
            </Button>
          ) : (
            <Button onClick={sendEmail} loading={sending} icon={<Send size={16} />} disabled={isVoid || !message.trim() || !subject.trim()}>
              {sending ? 'Mengirim…' : 'Kirim email'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {isReminder ? (
          <div className="flex items-baseline justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5 text-sm">
            <span className="text-neutral-600">Sisa tagihan</span>
            <span className="font-bold tabular-nums text-neutral-900">{formatCurrency(invoiceBalance(invoice), invoice.currency)}</span>
          </div>
        ) : (
          <SegmentedControl
            fullWidth
            label="Kirim lewat"
            value={channel}
            onChange={switchChannel}
            options={[
              { value: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle size={14} /> },
              { value: 'email', label: 'Email', icon: <Mail size={14} /> },
            ]}
          />
        )}

        {isVoid && <Alert tone="warning">Invoice ini dibatalkan dan tidak bisa dikirim.</Alert>}
        {isReminder && !isVoid && !remindable && <Alert tone="info">Invoice ini tidak punya sisa tagihan yang perlu diingatkan.</Alert>}
        {isReminder && remindable && lastReminderAt && (
          <Alert tone="info">
            Pengingat terakhir dikirim {daysAgoLabel(lastReminderAt)} ({formatDateTime(lastReminderAt)}).
          </Alert>
        )}

        {channel === 'whatsapp' ? (
          <Field
            label="Nomor WhatsApp pelanggan"
            hint={whatsappNumber(phone) ? `Dikirim ke +${whatsappNumber(phone)}` : 'Kosongkan untuk memilih kontak di WhatsApp.'}
          >
            <Input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0812 3456 7890" />
          </Field>
        ) : (
          <>
            <Field label="Kepada" error={emailError}>
              <Input
                type="email"
                inputMode="email"
                value={to}
                onChange={e => {
                  setTo(e.target.value);
                  if (emailError) setEmailError('');
                }}
                placeholder="pelanggan@email.com"
              />
            </Field>
            <Field label="Subjek">
              <Input value={subject} maxLength={200} onChange={e => setSubject(e.target.value)} />
            </Field>
          </>
        )}

        <Field
          label="Pesan"
          hint={isReminder ? 'Teks awal pengingat bisa diubah di Pengaturan → Pesan pengiriman.' : 'Teks awal bisa diubah di Pengaturan → Pesan pengiriman.'}
        >
          <Textarea rows={channel === 'email' ? 9 : 8} maxLength={channel === 'email' ? 5000 : 2000} value={message} onChange={e => setMessage(e.target.value)} />
        </Field>

        {channel === 'email' && (
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-neutral-300 text-primary-700 focus:ring-primary-600"
              checked={attach}
              onChange={e => setAttach(e.target.checked)}
            />
            Lampirkan PDF ({pdfFilename})
          </label>
        )}
        {draftNote}
      </div>
    </Modal>
  );
};

export default SendDialog;
