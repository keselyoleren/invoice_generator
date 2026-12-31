import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActivityCard from './ActivityCard';
import type { Invoice, InvoiceDelivery, InvoicePayment, PaymentClaim } from '../../types/invoice';

vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../context/OrgContext', () => ({ useOrg: () => ({ orgId: 'org1' }) }));

const payments: InvoicePayment[] = [
  { id: 'p1', amount: 6_250_000, date: '2026-12-07', method: 'transfer', source: 'down_payment', createdAt: '2026-12-07T05:00:00.000Z', createdBy: 'u' },
];
const claims: PaymentClaim[] = [
  { id: 'c1', amount: 6_250_000, date: '2026-12-21', method: 'qris', status: 'pending', createdAt: '2026-12-21T03:00:00.000Z' },
];
vi.mock('../../services/payments', () => ({
  subscribePayments: (_d: unknown, _o: string, _i: string, onChange: (p: InvoicePayment[]) => void) => {
    onChange(payments);
    return () => {};
  },
}));
vi.mock('../../services/claims', () => ({
  subscribeClaims: (_d: unknown, _o: string, _i: string, onChange: (c: PaymentClaim[]) => void) => {
    onChange(claims);
    return () => {};
  },
}));

const invoice = {
  id: 'inv1', status: 'partially_paid', dueDate: '2026-12-21', currency: 'idr', language: 'id', total: 12_500_000,
  createdAt: '2026-12-02T02:00:00.000Z', viewedAt: '2026-12-03T01:00:00.000Z',
} as Invoice;
const deliveries: InvoiceDelivery[] = Array.from({ length: 5 }, (_, i) => ({
  id: `d${i}`, channel: 'whatsapp', to: '', status: 'opened', purpose: 'reminder', createdAt: `2026-12-1${i}T02:00:00.000Z`, createdBy: 'u',
}));

describe('ActivityCard', () => {
  it('shows the latest activity first and the rest on request', async () => {
    render(<ActivityCard invoice={invoice} deliveries={deliveries} today="2026-12-22" />);
    const items = () => within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items()).toHaveLength(6);
    expect(items()[0]).toHaveTextContent('Lewat jatuh tempo');
    expect(items()[1]).toHaveTextContent(/Pelanggan mengonfirmasi sudah bayar.*QRIS · menunggu dicek/);

    await userEvent.click(screen.getByRole('button', { name: 'Tampilkan semua (10)' }));
    expect(items()).toHaveLength(10);
    expect(items()[9]).toHaveTextContent('Invoice dibuat');
    expect(screen.getByText('DP diterima')).toBeInTheDocument();
  });
});
