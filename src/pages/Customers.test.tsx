import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Customers from './Customers';
import type { CustomerRecord } from '../types/customer';
import type { Invoice } from '../types/invoice';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));

const customer = (id: string, name: string, extra: Partial<CustomerRecord> = {}): CustomerRecord => ({
  id, name, nameKey: name.toLowerCase(), email: '', phone: '', address: '', createdAt: 't', updatedAt: 't', createdBy: 'u', ...extra,
});
const customers = [customer('c1', 'Toko Sinar', { phone: '0811 222 333' }), customer('c2', 'Warung Rina', { email: 'rina@w.test' })];
const invoices = [
  { id: 'i1', invoiceNumber: 'A', customerId: 'c1', customer: { name: 'Toko Sinar' }, status: 'sent', total: 5000, currency: 'idr', date: '2026-11-01', dueDate: '2026-12-31', createdAt: '1' },
  { id: 'i2', invoiceNumber: 'B', customer: { name: 'Pak Budi', email: '', address: '' }, status: 'paid', total: 100, currency: 'idr', date: '2026-11-01', dueDate: '2026-12-31', createdAt: '2' },
] as Invoice[];
const importCustomers = vi.fn(async () => 1);

vi.mock('../context/customers', () => ({ useCustomers: () => ({ customers, loading: false, importCustomers }) }));
vi.mock('../context/InvoiceContext', () => ({ useInvoices: () => ({ invoices, loading: false }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <Customers />
    </MemoryRouter>
  );

describe('Customers', () => {
  it('lists customers with what they still owe', () => {
    renderPage();
    const sinar = screen.getByText('Toko Sinar').closest('a')!;
    expect(sinar).toHaveAttribute('href', '/customers/c1');
    expect(sinar).toHaveTextContent(/Belum dibayar\s*Rp\s5\.000/);
  });

  it('searches by name, email or phone digits', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole('searchbox', { name: 'Cari pelanggan' }), '222333');
    expect(screen.getByText('Toko Sinar')).toBeInTheDocument();
    expect(screen.queryByText('Warung Rina')).not.toBeInTheDocument();
  });

  it('offers to import customers found only on invoices', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText(/1 pelanggan/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Impor dari invoice' }));
    expect(importCustomers).toHaveBeenCalledWith([expect.objectContaining({ name: 'Pak Budi' })]);
  });
});
