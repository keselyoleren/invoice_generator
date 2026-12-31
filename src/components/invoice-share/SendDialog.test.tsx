import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SendDialog from './SendDialog';
import type { Invoice } from '../../types/invoice';

vi.mock('../../config/firebase', () => ({ db: {}, auth: {}, functions: {} }));
const showToast = vi.fn();
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ showToast }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
vi.mock('../../context/OrgContext', () => ({
  useOrg: () => ({ orgId: 'org1', organization: { name: 'Studio', messages: { whatsapp: '' } }, role: 'staff' }),
}));
const setInvoiceFields = vi.fn(async () => {});
const setInvoiceStatus = vi.fn(async () => {});
vi.mock('../../context/InvoiceContext', () => ({ useInvoices: () => ({ setInvoiceFields, setInvoiceStatus }) }));
const logDelivery = vi.fn(async () => {});
const sendInvoiceEmail = vi.fn(async () => ({ sent: true, simulated: false }));
vi.mock('../../services/sharing', async () => ({
  generatePublicToken: () => 'NewTokenNewTokenNewTokenNewToken',
  publicInvoiceUrl: (t: string) => `https://app.test/i/${t}`,
  logDelivery: (...a: unknown[]) => logDelivery(...(a as [])),
  sendInvoiceEmail: (...a: unknown[]) => sendInvoiceEmail(...(a as [])),
}));

const invoice = (extra: Partial<Invoice> = {}) =>
  ({
    id: 'inv1', invoiceNumber: 'INV-7', dueDate: '2026-12-31', status: 'draft', total: 1500000, currency: 'idr', language: 'id',
    customer: { name: 'Rina', email: 'rina@test.dev', address: '', phone: '0812 3456 7890' }, business: { name: 'Studio', email: '', address: '' },
    ...extra,
  }) as Invoice;

const renderDialog = (
  inv: Invoice,
  channel: 'whatsapp' | 'email' = 'whatsapp',
  extra: { purpose?: 'invoice' | 'reminder'; lastReminderAt?: string } = {}
) => {
  const onClose = vi.fn();
  render(
    <SendDialog open onClose={onClose} invoice={inv} initialChannel={channel} pdfBase64={async () => 'JVBER'} pdfFilename="invoice-INV-7.pdf" {...extra} />
  );
  return { onClose };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('SendDialog', () => {
  it('opens WhatsApp with the message and link, then saves the new link, marks the draft sent and logs it', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const user = userEvent.setup();
    const { onClose } = renderDialog(invoice());
    const message = screen.getByLabelText('Pesan') as HTMLTextAreaElement;
    expect(message.value).toContain('Halo Rina');
    expect(message.value).toContain('https://app.test/i/NewTokenNewTokenNewTokenNewToken');
    expect(screen.getByText('Dikirim ke +6281234567890')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Buka WhatsApp' }));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/6281234567890\?text=Halo%20Rina/), '_blank', 'noopener,noreferrer');
    expect(onClose).toHaveBeenCalled();
    await waitFor(() => expect(logDelivery).toHaveBeenCalledWith({}, 'org1', 'inv1', 'u1', { channel: 'whatsapp', to: '6281234567890', status: 'opened' }));
    expect(setInvoiceFields).toHaveBeenCalledWith('inv1', { publicToken: 'NewTokenNewTokenNewTokenNewToken' });
    expect(setInvoiceStatus).toHaveBeenCalledWith('inv1', 'sent');
  });

  it('keeps an existing link and status', async () => {
    vi.spyOn(window, 'open').mockImplementation(() => null);
    const user = userEvent.setup();
    renderDialog(invoice({ status: 'sent', publicToken: 'OldTokenOldTokenOldTokenOldToken' }));
    expect((screen.getByLabelText('Pesan') as HTMLTextAreaElement).value).toContain('/i/OldTokenOldTokenOldTokenOldToken');
    await user.click(screen.getByRole('button', { name: 'Buka WhatsApp' }));
    await waitFor(() => expect(logDelivery).toHaveBeenCalled());
    expect(setInvoiceFields).not.toHaveBeenCalled();
    expect(setInvoiceStatus).not.toHaveBeenCalled();
  });

  it('sends an email with the PDF attached through the server', async () => {
    const user = userEvent.setup();
    renderDialog(invoice({ publicToken: 'OldTokenOldTokenOldTokenOldToken' }), 'email');
    expect(screen.getByLabelText('Kepada')).toHaveValue('rina@test.dev');
    expect(screen.getByLabelText('Subjek')).toHaveValue('Invoice INV-7 dari Studio');
    await user.click(screen.getByRole('button', { name: 'Kirim email' }));
    await waitFor(() =>
      expect(sendInvoiceEmail).toHaveBeenCalledWith({}, expect.objectContaining({
        orgId: 'org1', invoiceId: 'inv1', to: 'rina@test.dev', subject: 'Invoice INV-7 dari Studio',
        attachment: { filename: 'invoice-INV-7.pdf', contentBase64: 'JVBER' },
      }))
    );
    expect(showToast).toHaveBeenCalledWith('Email terkirim ke rina@test.dev.', 'success');
  });

  it('asks for a valid address and refuses a cancelled invoice', async () => {
    const user = userEvent.setup();
    renderDialog(invoice({ customer: { name: 'Rina', email: '', address: '' } }), 'email');
    await user.click(screen.getByRole('button', { name: 'Kirim email' }));
    expect(screen.getByText('Isi alamat email yang valid.')).toBeInTheDocument();
    expect(sendInvoiceEmail).not.toHaveBeenCalled();
  });

  it('cannot send a cancelled invoice', () => {
    renderDialog(invoice({ status: 'void' }));
    expect(screen.getByText('Invoice ini dibatalkan dan tidak bisa dikirim.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buka WhatsApp' })).toBeDisabled();
  });

  describe('payment reminder', () => {
    it('opens WhatsApp with the reminder text, logs it as a reminder and leaves the status alone', async () => {
      const open = vi.spyOn(window, 'open').mockImplementation(() => null);
      const user = userEvent.setup();
      renderDialog(invoice({ status: 'partially_paid', amountPaid: 500000, publicToken: 'OldTokenOldTokenOldTokenOldToken' }), 'email', { purpose: 'reminder' });
      expect(screen.getByText('Ingatkan pembayaran INV-7')).toBeInTheDocument();
      expect(screen.queryByText('Email')).not.toBeInTheDocument();
      const message = (screen.getByLabelText('Pesan') as HTMLTextAreaElement).value;
      expect(message).toContain('Mengingatkan dengan hormat');
      expect(message).toContain('/i/OldTokenOldTokenOldTokenOldToken');

      await user.click(screen.getByRole('button', { name: 'Buka WhatsApp' }));
      expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/6281234567890\?text=Halo%20Rina/), '_blank', 'noopener,noreferrer');
      await waitFor(() =>
        expect(logDelivery).toHaveBeenCalledWith({}, 'org1', 'inv1', 'u1', { channel: 'whatsapp', to: '6281234567890', status: 'opened', purpose: 'reminder' })
      );
      expect(setInvoiceStatus).not.toHaveBeenCalled();
    });

    it('shows when the last reminder went out', () => {
      renderDialog(invoice({ status: 'sent' }), 'whatsapp', { purpose: 'reminder', lastReminderAt: new Date().toISOString() });
      expect(screen.getByText(/Pengingat terakhir dikirim hari ini/)).toBeInTheDocument();
    });

    it('does not remind about a paid invoice', () => {
      renderDialog(invoice({ status: 'paid' }), 'whatsapp', { purpose: 'reminder' });
      expect(screen.getByText('Invoice ini tidak punya sisa tagihan yang perlu diingatkan.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Buka WhatsApp' })).toBeDisabled();
    });
  });
});
