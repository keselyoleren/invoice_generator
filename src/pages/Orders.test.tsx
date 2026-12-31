import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Orders from './Orders';
import type { OrderContextType } from '../context/orders';
import type { OrderImport, OrderSheet } from '../types/order';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));
const showToast = vi.fn();
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast }) }));
const user = { uid: 'u1' };
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user }) }));
vi.mock('../context/InvoiceContext', () => ({
  useInvoices: () => ({ loading: false, invoices: [{ id: 'inv1', invoiceNumber: 'INV/2026/12/0001', status: 'draft', dueDate: '2026-12-31' }] }),
}));
const products: never[] = [];
vi.mock('../context/products', () => ({ useProducts: () => ({ products }) }));
let orders: OrderContextType;
vi.mock('../context/orders', () => ({ useOrders: () => orders }));

const HEADER = ['Waktu', 'Nama', 'WhatsApp', 'Produk & Varian', 'Qty', 'Status'];
const google = vi.hoisted(() => ({
  hasGoogleAccess: vi.fn(() => false),
  requestGoogleAccess: vi.fn(async () => {}),
  pickSpreadsheet: vi.fn(),
  readTabs: vi.fn(),
  readRows: vi.fn(),
  preloadGoogle: vi.fn(async () => {}),
}));
vi.mock('../services/googleSheets', async original => ({ ...(await original<object>()), ...google }));

const sheet: OrderSheet = {
  spreadsheetId: 'abc', spreadsheetName: 'Pesanan & Stok', tab: 'Pesanan', columns: {}, acceptedStatus: 'DITERIMA', connectedAt: 't', connectedBy: 'u1',
};
const done = (id: string, extra: Partial<OrderImport> = {}): OrderImport => ({
  id, groupId: 'g', customerName: 'Rina', items: [{ description: 'Keychain Zoa', quantity: 2 }], createdAt: 't', createdBy: 'u1', ...extra,
});
const show = () => render(<MemoryRouter><Orders /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  orders = {
    configured: true, canConnect: true, canImport: true, loading: false, sheet: null, imports: [], problems: [], hasAccess: false, checking: false,
    lastCheckedAt: null, error: null, check: vi.fn(async () => {}), connect: vi.fn(async () => {}), disconnect: vi.fn(async () => {}), redo: vi.fn(async () => {}),
  };
  google.pickSpreadsheet.mockResolvedValue({ id: 'abc', name: 'Pesanan & Stok' });
  google.readTabs.mockResolvedValue([{ title: 'Stok', header: ['Nama Produk'] }, { title: 'Pesanan', header: HEADER }]);
  google.readRows.mockResolvedValue([
    HEADER,
    [46386, 'TES - Budi Dummy', '0812', 'Keychain Zoa (60k)', 2, 'DITERIMA'],
    [46387, 'Sinta', '0878', 'Strap Zoa (30k)', 1, 'DITERIMA'],
    [46387, 'Rina', '0811', 'Keychain Zoa (60k)', 1, 'DITERIMA'],
    [46387, 'Andi', '0813', 'Keychain Zoa (60k)', 1, 'DITOLAK'],
  ]);
});

describe('Orders', () => {
  it('connects a sheet: recognizes it, lists the orders and makes drafts of the ticked ones', async () => {
    const ui = userEvent.setup();
    show();
    await ui.click(screen.getByRole('button', { name: 'Hubungkan Google Sheet' }));
    const dialog = await screen.findByRole('dialog');
    expect(google.requestGoogleAccess).toHaveBeenCalledWith('u1');
    expect(within(dialog).getByLabelText('Tab pesanan')).toHaveValue('Pesanan');
    expect(await within(dialog).findByText('3 pesanan belum punya invoice')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Buat draf untuk status')).toHaveValue('DITERIMA');
    expect(within(dialog).getByRole('checkbox', { name: /TES - Budi Dummy/ })).not.toBeChecked();

    await ui.click(within(dialog).getByRole('checkbox', { name: /Sinta/ }));
    await ui.click(within(dialog).getByRole('button', { name: 'Hubungkan & buat 1 draf' }));
    await waitFor(() => expect(orders.connect).toHaveBeenCalled());
    const [input, chosen, skipped] = vi.mocked(orders.connect).mock.calls[0];
    expect(input).toEqual({
      spreadsheetId: 'abc', spreadsheetName: 'Pesanan & Stok', tab: 'Pesanan', acceptedStatus: 'DITERIMA',
      columns: { time: 'Waktu', name: 'Nama', phone: 'WhatsApp', product: 'Produk & Varian', quantity: 'Qty', status: 'Status' },
    });
    expect(chosen.map(o => o.customer.name)).toEqual(['Rina']);
    expect(skipped.map(o => o.customer.name)).toEqual(['TES - Budi Dummy', 'Sinta']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('asks for a column it does not recognize', async () => {
    const ui = userEvent.setup();
    google.readTabs.mockResolvedValue([{ title: 'Data', header: ['Waktu', 'Nama', 'Isi'] }]);
    google.readRows.mockResolvedValue([['Waktu', 'Nama', 'Isi'], [46387, 'Rina', 'Keychain Zoa (60k)']]);
    show();
    await ui.click(screen.getByRole('button', { name: 'Hubungkan Google Sheet' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Pilih kolom produk')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Hubungkan' })).toBeDisabled();
    await ui.selectOptions(within(dialog).getByLabelText('Produk'), 'Isi');
    expect(await within(dialog).findByRole('button', { name: 'Hubungkan & buat 1 draf' })).toBeEnabled();
  });

  it('does nothing when the picker is closed', async () => {
    const ui = userEvent.setup();
    google.pickSpreadsheet.mockResolvedValue(null);
    show();
    await ui.click(screen.getByRole('button', { name: 'Hubungkan Google Sheet' }));
    await waitFor(() => expect(google.pickSpreadsheet).toHaveBeenCalled());
    expect(google.readTabs).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });

  it('shows handled orders, what to correct, and lets skipped ones be done after all', async () => {
    const ui = userEvent.setup();
    orders.sheet = sheet;
    orders.imports = [done('g-1', { invoiceId: 'inv1' }), done('g-2', { customerName: 'Sinta' }), done('g-3', { customerName: 'Andi', invoiceId: 'gone' })];
    orders.problems = [{ row: 7, name: 'Budi', message: 'Produk kosong.' }];
    show();
    expect(screen.getByRole('link', { name: 'INV/2026/12/0001' })).toHaveAttribute('href', '/invoices/inv1');
    expect(screen.getByText(/Baris 7, Budi: Produk kosong/)).toBeInTheDocument();
    expect(screen.getByText('Invoice dihapus')).toBeInTheDocument();
    const skipped = screen.getByText('Dilewati').closest('li')!;
    await ui.click(within(skipped).getByRole('button', { name: 'Buat draf' }));
    expect(orders.redo).toHaveBeenCalledWith('g-2');
    await ui.click(screen.getByRole('button', { name: 'Ambil pesanan' }));
    expect(orders.check).toHaveBeenCalled();
  });

  it('leaves connecting to owners and admins, and says when the app is not set up', () => {
    orders.canConnect = false;
    const { unmount } = show();
    expect(screen.queryByRole('button', { name: 'Hubungkan Google Sheet' })).not.toBeInTheDocument();
    unmount();
    orders.canConnect = true;
    orders.configured = false;
    show();
    expect(screen.getByRole('button', { name: 'Hubungkan Google Sheet' })).toBeDisabled();
    expect(screen.getByText(/belum diaktifkan/)).toBeInTheDocument();
  });
});
