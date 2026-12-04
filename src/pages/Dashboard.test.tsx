import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard';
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
  createdAt: '2026-11-01T00:00:00Z',
  ...extra,
});

let invoices: Invoice[] = [];
vi.mock('../context/InvoiceContext', () => ({ useInvoices: () => ({ invoices, loading: false }) }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { displayName: 'Andi Wijaya' } }) }));
vi.mock('../context/OrgContext', () => ({ useOrg: () => ({ organization: { name: 'Toko Sinar' } }) }));

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );

describe('Dashboard', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T10:00:00+07:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('greets the user and invites to create the first invoice', () => {
    invoices = [];
    renderDashboard();
    expect(screen.getByRole('heading', { name: 'Halo, Andi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buat Invoice Baru' })).toHaveAttribute('href', '/invoices/new');
  });

  it('sums overdue amounts and lists unpaid invoices by due date', () => {
    invoices = [
      invoice('later', { dueDate: '2026-12-20' }),
      invoice('late', { dueDate: '2026-12-01' }),
      invoice('paid', { status: 'paid', dueDate: '2026-11-01' }),
      invoice('dp', { status: 'partially_paid', dueDate: '2026-11-15', balanceDue: 60 }),
      invoice('settle', { invoiceType: 'pelunasan', parentInvoiceId: 'dp', dueDate: '2026-12-10' }),
    ];
    renderDashboard();
    // LATE is overdue; DP is past due too, but its balance is now billed by SETTLE.
    const kpis = screen.getByTestId('kpis');
    expect(kpis).toHaveTextContent('1 invoice lewat jatuh tempo');
    expect(kpis).toHaveTextContent(/Jatuh tempoRp\s100/);

    const toCollect = screen.getByRole('heading', { name: 'Perlu ditagih' }).closest('.rounded-2xl') as HTMLElement;
    const numbers = within(toCollect).getAllByRole('link').map(a => within(a).getByText(/^[A-Z]+$/).textContent);
    expect(numbers).toEqual(['LATE', 'SETTLE', 'LATER']);
    expect(within(toCollect).getAllByRole('link')[0]).toHaveAttribute('href', '/invoices/late/edit');
  });

  it('switches currency when both are in use', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    vi.useRealTimers();
    invoices = [invoice('a', { total: 100 }), invoice('b', { total: 100 }), invoice('c', { currency: 'usd', total: 7 })];
    renderDashboard();
    const kpis = screen.getByTestId('kpis');
    expect(kpis).toHaveTextContent(/DitagihRp\s200/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'USD' }));
    expect(kpis).toHaveTextContent('$7.00');
  });
});
