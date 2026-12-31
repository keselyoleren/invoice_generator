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
  useInvoices: () => ({ invoices, deleteInvoice: vi.fn(), setInvoiceStatus: vi.fn(), markInvoicePaid: vi.fn(async () => {}), loading: false }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn(), user: { email: 'a@b.c' } }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../context/orders', () => ({ useOrders: () => ({ sheet: null }) }));
vi.mock('../context/OrgContext', () => ({ useOrg: () => ({ organization: { name: 'Toko' }, role: 'owner' }) }));
const exportWorkbook = vi.fn();
vi.mock('../hooks/useWorkspaceExport', () => ({ useWorkspaceExport: () => ({ exportWorkbook, exporting: false }) }));

const row = (number: string) => document.querySelector(`[data-invoice="${number}"]`) as HTMLElement;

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

  it('filters overdue invoices', async () => {
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Jatuh Tempo' }));
    expect(screen.getByText('LATE')).toBeInTheDocument();
    expect(screen.getByText('DPLATE')).toBeInTheDocument();
    expect(screen.queryByText('DUETODAY')).not.toBeInTheDocument();
    expect(screen.queryByText('PAIDLATE')).not.toBeInTheDocument();
  });
});

describe('InvoiceList on a wide screen', () => {
  const many: Invoice[] = Array.from({ length: 60 }, (_, i) =>
    invoice(`n${String(i).padStart(3, '0')}`, { date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`, total: i * 10 })
  );

  beforeEach(() => {
    window.matchMedia = ((q: string) => ({
      matches: true,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    // @ts-expect-error test cleanup
    delete window.matchMedia;
    invoices.splice(0, invoices.length, ...original);
  });
  const original = [...invoices];

  const renderList = () =>
    render(
      <MemoryRouter>
        <InvoiceList />
      </MemoryRouter>
    );

  it('sorts by a column and pages through many invoices', async () => {
    invoices.splice(0, invoices.length, ...many);
    const user = userEvent.setup();
    renderList();
    expect(screen.getAllByRole('row')).toHaveLength(26); // header + 25
    expect(screen.getByText('Menampilkan 25 dari 60 invoice')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Jumlah' }));
    expect(screen.getByRole('columnheader', { name: /Jumlah/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getAllByRole('row')[1]).toHaveAttribute('data-invoice', 'N059');
    await user.click(screen.getByRole('button', { name: 'Jumlah' }));
    expect(screen.getAllByRole('row')[1]).toHaveAttribute('data-invoice', 'N000');

    await user.click(screen.getByRole('button', { name: 'Tampilkan 25 lagi' }));
    expect(screen.getByText('Menampilkan 50 dari 60 invoice')).toBeInTheDocument();
  });

  it('selects invoices and asks before deleting them', async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole('checkbox', { name: 'Pilih invoice LATE' }));
    await user.click(screen.getByRole('checkbox', { name: 'Pilih invoice DRAFT' }));
    expect(screen.getByText('2 dipilih')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hapus' }));
    expect(screen.getByRole('alertdialog', { name: 'Hapus 2 invoice?' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Batal' }));
    await user.click(screen.getByRole('checkbox', { name: 'Pilih semua invoice yang tampil' }));
    expect(screen.getByText(`${original.length} dipilih`)).toBeInTheDocument();
  });
});
