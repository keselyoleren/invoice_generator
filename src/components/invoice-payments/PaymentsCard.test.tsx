import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PaymentsCard from './PaymentsCard';
import type { Invoice, InvoicePayment } from '../../types/invoice';

vi.mock('../../config/firebase', () => ({ db: {}, storage: {} }));
const showToast = vi.fn();
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ showToast }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
let role = 'staff';
vi.mock('../../context/OrgContext', () => ({ useOrg: () => ({ orgId: 'org1', role }) }));

let stored: InvoicePayment[] = [];
const recordPayment = vi.fn(async () => 'p9');
const removePayment = vi.fn(async () => {});
vi.mock('../../services/payments', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/payments')>()),
  subscribePayments: (_db: unknown, _org: string, _id: string, onChange: (p: InvoicePayment[]) => void) => {
    onChange(stored);
    return () => {};
  },
  recordPayment: (...a: unknown[]) => recordPayment(...(a as [])),
}));
vi.mock('../../services/invoices', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/invoices')>()),
  removePayment: (...a: unknown[]) => removePayment(...(a as [])),
}));

const invoice = (extra: Partial<Invoice> = {}) =>
  ({ id: 'inv1', invoiceNumber: 'INV-7', status: 'partially_paid', total: 900_000, amountPaid: 300_000, currency: 'idr', language: 'id', ...extra }) as Invoice;
const payment = (id: string, createdBy: string, extra: Partial<InvoicePayment> = {}): InvoicePayment => ({
  id, amount: 300_000, date: '2026-12-01', method: 'transfer', createdAt: 't', createdBy, ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  role = 'staff';
  stored = [payment('p1', 'u1', { note: 'Cicilan 1' }), payment('p2', 'other', { method: 'cash', source: 'down_payment' })];
});

describe('PaymentsCard', () => {
  it('lists the payments, with removal only for payments one may remove', () => {
    render(<PaymentsCard invoice={invoice()} />);
    const list = screen.getByRole('list', { name: 'Daftar pembayaran' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Cicilan 1')).toBeInTheDocument();
    expect(within(list).getByText('Uang muka')).toBeInTheDocument();
    expect(within(list).getByText(/Tunai/)).toBeInTheDocument();
    // Staff remove only what they recorded.
    expect(within(list).getAllByRole('button', { name: /Hapus pembayaran/ })).toHaveLength(1);
  });

  it('records an instalment, suggesting the balance', async () => {
    render(<PaymentsCard invoice={invoice()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Catat' }));
    const amount = screen.getByLabelText('Nominal') as HTMLInputElement;
    expect(amount.value).toBe('600.000');
    await userEvent.clear(amount);
    await userEvent.type(amount, '300000');
    await userEvent.type(screen.getByLabelText(/Catatan/), 'Cicilan 2');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(recordPayment).toHaveBeenCalled());
    expect(recordPayment).toHaveBeenCalledWith(
      {}, {}, 'org1', 'inv1', 'u1',
      expect.objectContaining({ amount: 300_000, method: 'transfer', note: 'Cicilan 2' }),
      null
    );
    expect(showToast).toHaveBeenCalledWith('Pembayaran dicatat', 'success');
  });

  it('removes a payment after confirmation', async () => {
    role = 'owner';
    render(<PaymentsCard invoice={invoice()} />);
    await userEvent.click(screen.getAllByRole('button', { name: /Hapus pembayaran/ })[1]);
    await userEvent.click(screen.getByRole('button', { name: 'Hapus' }));
    await waitFor(() => expect(removePayment).toHaveBeenCalledWith({}, 'org1', 'u1', 'inv1', 'p2'));
  });

  it('offers no recording for a paid, void or draft invoice, or to viewers', () => {
    for (const status of ['paid', 'void', 'draft'] as const) {
      const { unmount } = render(<PaymentsCard invoice={invoice({ status, amountPaid: status === 'paid' ? 900_000 : 0 })} />);
      expect(screen.queryByRole('button', { name: 'Catat' })).toBeNull();
      unmount();
    }
    role = 'viewer';
    render(<PaymentsCard invoice={invoice()} />);
    expect(screen.queryByRole('button', { name: 'Catat' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Hapus pembayaran/ })).toBeNull();
  });
});
