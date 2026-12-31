import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PaymentClaimsCard from './PaymentClaimsCard';
import type { Invoice, PaymentClaim } from '../../types/invoice';

vi.mock('../../config/firebase', () => ({ db: {}, storage: {}, functions: {} }));
const showToast = vi.fn();
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ showToast }) }));
let role = 'staff';
vi.mock('../../context/OrgContext', () => ({ useOrg: () => ({ orgId: 'org1', role }) }));

let stored: PaymentClaim[] = [];
const resolvePaymentClaim = vi.fn(async () => ({ status: 'accepted' }));
vi.mock('../../services/claims', () => ({
  subscribePendingClaims: (_db: unknown, _org: string, _id: string, onChange: (c: PaymentClaim[]) => void) => {
    onChange(stored);
    return () => {};
  },
  resolvePaymentClaim: (...a: unknown[]) => resolvePaymentClaim(...(a as [])),
}));

const invoice = { id: 'inv1', invoiceNumber: 'INV-7', status: 'sent', total: 900_000, currency: 'idr', language: 'id' } as Invoice;
const claim = (id: string, extra: Partial<PaymentClaim> = {}): PaymentClaim => ({
  id, amount: 450_000, date: '2026-12-06', method: 'transfer', status: 'pending', createdAt: '2026-12-06T10:00:00.000Z', ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  role = 'staff';
  stored = [claim('c1', { payerName: 'Rina', proofPath: 'organizations/org1/invoices/inv1/claims/c1/bukti.jpg' }), claim('c2', { method: 'qris' })];
});

describe('PaymentClaimsCard', () => {
  it('lists what customers say they paid, with the proof', () => {
    render(<PaymentClaimsCard invoice={invoice} />);
    expect(screen.getByRole('heading', { name: 'Menunggu konfirmasi (2)' })).toBeInTheDocument();
    expect(screen.getByText(/a\.n\. Rina/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lihat bukti transfer' })).toBeInTheDocument();
    expect(screen.getByText('Tanpa bukti transfer.')).toBeInTheDocument();
  });

  it('accepts or rejects a claim on the server', async () => {
    const user = userEvent.setup();
    render(<PaymentClaimsCard invoice={invoice} />);
    await user.click(screen.getAllByRole('button', { name: 'Konfirmasi' })[0]);
    await waitFor(() => expect(resolvePaymentClaim).toHaveBeenCalledWith({}, 'org1', 'inv1', 'c1', true));
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Pembayaran Rp.450\.000 dicatat$/), 'success');
    await user.click(screen.getAllByRole('button', { name: 'Tolak' })[1]);
    await waitFor(() => expect(resolvePaymentClaim).toHaveBeenCalledWith({}, 'org1', 'inv1', 'c2', false));
  });

  it('is read-only for viewers and hidden without claims', () => {
    role = 'viewer';
    const { unmount } = render(<PaymentClaimsCard invoice={invoice} />);
    expect(screen.queryByRole('button', { name: 'Konfirmasi' })).not.toBeInTheDocument();
    unmount();
    stored = [];
    const { container } = render(<PaymentClaimsCard invoice={invoice} />);
    expect(container).toBeEmptyDOMElement();
  });
});
