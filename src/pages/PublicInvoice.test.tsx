import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PublicInvoice from './PublicInvoice';
import type { Invoice } from '../types/invoice';

vi.mock('../config/firebase', () => ({ db: {}, auth: {}, functions: {} }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

const getPublicInvoice = vi.fn();
const recordInvoiceView = vi.fn();
const submitPaymentClaim = vi.fn(async () => ({ claimId: 'c1' }));
vi.mock('../services/claims', async importOriginal => ({
  ...(await importOriginal<typeof import('../services/claims')>()),
  submitPaymentClaim: (...args: unknown[]) => submitPaymentClaim(...(args as [])),
}));
vi.mock('../services/sharing', () => ({
  getPublicInvoice: (...args: unknown[]) => getPublicInvoice(...args),
  recordInvoiceView: (...args: unknown[]) => recordInvoiceView(...args),
}));

const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
const invoice = (extra: Partial<Invoice> = {}) =>
  ({
    id: TOKEN, invoiceNumber: 'INV-7', date: '2026-12-01', dueDate: '2099-12-31', status: 'sent', total: 1500000, balanceDue: 1500000,
    subtotal: 1500000, taxTotal: 0, currency: 'idr', language: 'id', createdAt: '', notes: 'Transfer BCA 123 a.n. Studio',
    customer: { name: 'Rina', email: '', address: '' }, business: { name: 'Studio Senja', email: 'halo@senja.test', address: '', phone: '0812' },
    items: [{ id: 'a', description: 'Desain', quantity: 1, price: 1500000 }],
    ...extra,
  }) as Invoice;

const open = () =>
  render(
    <MemoryRouter initialEntries={[`/i/${TOKEN}`]}>
      <Routes>
        <Route path="/i/:token" element={<PublicInvoice />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  getPublicInvoice.mockReset();
  recordInvoiceView.mockReset();
  sessionStorage.clear();
  localStorage.clear();
  submitPaymentClaim.mockClear();
});

describe('PublicInvoice', () => {
  it('shows the amount due, how to pay and the download, and records the view once', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice() });
    const { unmount } = open();
    expect(await screen.findByText('Invoice INV-7 untuk Rina')).toBeInTheDocument();
    expect(screen.getByText(/Rp\s1\.500\.000/, { selector: 'p.text-3xl' })).toBeInTheDocument();
    expect(screen.getByText(/Jatuh tempo 31 Desember 2099/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cara pembayaran' }).nextElementSibling).toHaveTextContent('Transfer BCA 123 a.n. Studio');
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    expect(recordInvoiceView).toHaveBeenCalledTimes(1);
    unmount();
    open();
    await screen.findByText('Invoice INV-7 untuk Rina');
    expect(recordInvoiceView).toHaveBeenCalledTimes(1);
  });

  it('says when it is overdue or paid', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice({ dueDate: '2020-01-01' }) });
    const { unmount } = open();
    expect(await screen.findByText(/Lewat jatuh tempo sejak 1 Januari 2020/)).toBeInTheDocument();
    unmount();
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice({ status: 'paid', balanceDue: 0 }) });
    open();
    expect(await screen.findByText('Invoice ini sudah lunas. Terima kasih!')).toBeInTheDocument();
    expect(screen.queryByText('Cara pembayaran')).not.toBeInTheDocument();
  });

  it('shows a cancelled invoice as cancelled, without the document', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice({ status: 'void' }) });
    open();
    expect(await screen.findByText('Invoice ini dibatalkan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  });

  it('explains a missing link', async () => {
    getPublicInvoice.mockResolvedValue(null);
    open();
    expect(await screen.findByText('Link tidak ditemukan')).toBeInTheDocument();
    expect(recordInvoiceView).not.toHaveBeenCalled();
  });

  it('speaks English for an English invoice', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice({ language: 'en', currency: 'usd', total: 90, balanceDue: 90 }) });
    open();
    expect(await screen.findByText('Invoice INV-7 for Rina')).toBeInTheDocument();
    expect(screen.getByText('Amount due')).toBeInTheDocument();
  });

  it('lets the customer confirm a payment, and remembers it', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice({ balanceDue: 900000, amountPaid: 600000, status: 'partially_paid' }) });
    const user = userEvent.setup();
    const { unmount } = open();
    await user.click(await screen.findByRole('button', { name: 'Saya sudah bayar' }));
    expect(screen.getByRole('dialog', { name: 'Konfirmasi pembayaran' })).toBeInTheDocument();
    expect((screen.getByLabelText('Jumlah yang dibayar') as HTMLInputElement).value).toBe('900.000');
    await user.type(screen.getByLabelText('Nama pengirim (opsional)'), 'Rina W');
    await user.upload(screen.getByTestId('claim-proof'), new File(['%PDF-1.7'], 'bukti.pdf', { type: 'application/pdf' }));
    expect(screen.getByText('bukti.pdf')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kirim konfirmasi' }));

    await waitFor(() =>
      expect(submitPaymentClaim).toHaveBeenCalledWith(
        {},
        TOKEN,
        expect.objectContaining({ amount: 900000, method: 'transfer', payerName: 'Rina W' }),
        expect.objectContaining({ name: 'bukti.pdf' })
      )
    );
    expect(await screen.findByText(/Konfirmasi pembayaran terkirim\. Studio Senja akan mengecek/)).toBeInTheDocument();
    unmount();
    open();
    expect(await screen.findByRole('button', { name: 'Kirim konfirmasi lagi' })).toBeInTheDocument();
  });

  it('refuses more than the balance before sending', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice() });
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Saya sudah bayar' }));
    const amount = screen.getByLabelText('Jumlah yang dibayar');
    await user.clear(amount);
    await user.type(amount, '2000000');
    await user.click(screen.getByRole('button', { name: 'Kirim konfirmasi' }));
    expect(await screen.findByText('Jumlahnya melebihi sisa tagihan.')).toBeInTheDocument();
    expect(submitPaymentClaim).not.toHaveBeenCalled();
  });

  it('has no confirmation once paid', async () => {
    getPublicInvoice.mockResolvedValue({ orgId: 'o', invoice: invoice({ status: 'paid', balanceDue: 0 }) });
    open();
    await screen.findByText('Invoice ini sudah lunas. Terima kasih!');
    expect(screen.queryByRole('button', { name: 'Saya sudah bayar' })).not.toBeInTheDocument();
  });
});
