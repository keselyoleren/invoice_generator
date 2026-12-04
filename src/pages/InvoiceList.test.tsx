import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import InvoiceList from './InvoiceList';
import type { Invoice } from '../types/invoice';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));

const invoice = (id: string, extra: Partial<Invoice>): Invoice => ({
  id,
  invoiceNumber: id.toUpperCase(),
  date: '2026-11-01',
  dueDate: '2026-12-31',
  customer: { name: `Pelanggan ${id}`, email: '', address: '' },
  business: { name: 'B', email: '', address: '' },
  items: [],
  status: 'sent',
  subtotal: 100,
  taxTotal: 0,
  total: 100,
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  ...extra,
});

const invoices: Invoice[] = [
  invoice('late', { dueDate: '2026-12-02' }),
  invoice('dueToday', { dueDate: '2026-12-03' }),
  invoice('paidLate', { status: 'paid', dueDate: '2026-11-15' }),
  invoice('dpLate', { status: 'partially_paid', dueDate: '2026-11-20', downPaymentAmount: 40, balanceDue: 60 }),
  invoice('draft', { status: 'draft', dueDate: '2026-11-01' }),
];

vi.mock('../context/InvoiceContext', () => ({
  useInvoices: () => ({ invoices, deleteInvoice: vi.fn(), loading: false }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn(), user: { email: 'a@b.c' } }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../context/OrgContext', () => ({ useOrg: () => ({ organization: { name: 'Toko' } }) }));

const row = (number: string) => screen.getByText(number).closest('.group') as HTMLElement;

describe('InvoiceList statuses', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T10:00:00+07:00'));
    render(
      <MemoryRouter>
        <InvoiceList />
      </MemoryRouter>
    );
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows unpaid invoices past their due date as Jatuh Tempo', () => {
    expect(within(row('LATE')).getByText('Jatuh Tempo')).toBeInTheDocument();
    expect(within(row('DPLATE')).getByText('Jatuh Tempo')).toBeInTheDocument();
    expect(within(row('DUETODAY')).getByText('Terkirim')).toBeInTheDocument();
    expect(within(row('PAIDLATE')).getByText('Lunas')).toBeInTheDocument();
    expect(within(row('DRAFT')).getByText('Draf')).toBeInTheDocument();
  });

  it('counts and filters overdue invoices', async () => {
    const user = userEvent.setup();
    const card = screen.getAllByText('Jatuh Tempo').find(el => el.closest('.rounded-2xl') && !el.closest('.group'))!;
    expect(card.parentElement?.querySelector('p')?.textContent).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Jatuh Tempo' }));
    expect(screen.getByText('LATE')).toBeInTheDocument();
    expect(screen.getByText('DPLATE')).toBeInTheDocument();
    expect(screen.queryByText('DUETODAY')).not.toBeInTheDocument();
    expect(screen.queryByText('PAIDLATE')).not.toBeInTheDocument();
  });
});
