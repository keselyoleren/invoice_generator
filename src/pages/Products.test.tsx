import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Products from './Products';
import type { ProductRecord } from '../types/product';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
let role = 'owner';
vi.mock('../context/OrgContext', () => ({ useOrg: () => ({ orgId: 'org1', role }) }));

const product = (id: string, name: string, extra: Partial<ProductRecord> = {}): ProductRecord => ({
  id, name, nameKey: name.toLowerCase(), price: 2_500_000, currency: 'idr', tax: 0, createdAt: 't', updatedAt: 't', createdBy: 'u', ...extra,
});
let products: ProductRecord[] = [];
const createProduct = vi.fn(async () => product('new', 'x'));
const updateProduct = vi.fn(async () => {});
const deleteProduct = vi.fn(async () => {});
vi.mock('../context/products', () => ({
  useProducts: () => ({ products, loading: false, createProduct, updateProduct, deleteProduct }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  role = 'owner';
  products = [product('p1', 'Desain logo', { tax: 11 }), product('p2', 'Hosting', { price: 20, currency: 'usd', notes: 'per bulan' })];
});

describe('Products', () => {
  it('starts empty with a way to add the first one', () => {
    products = [];
    render(<Products />);
    expect(screen.getByText('Belum ada produk atau jasa')).toBeInTheDocument();
  });

  it('lists products with price, PPN and note', () => {
    render(<Products />);
    const logo = screen.getByRole('button', { name: /Desain logo/ });
    expect(logo).toHaveTextContent(/PPN 11%/);
    expect(logo).toHaveTextContent(/Rp\s2\.500\.000/);
    expect(screen.getByRole('button', { name: /Hosting/ })).toHaveTextContent(/Tanpa PPN · per bulan.*\$20\.00/);
  });

  it('adds a product', async () => {
    const user = userEvent.setup();
    render(<Products />);
    await user.click(screen.getByRole('button', { name: 'Tambah produk' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nama produk / jasa'), 'Foto produk');
    await user.clear(within(dialog).getByLabelText('Harga satuan'));
    await user.type(within(dialog).getByLabelText('Harga satuan'), '750000');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() =>
      expect(createProduct).toHaveBeenCalledWith(expect.objectContaining({ name: 'Foto produk', price: 750_000, currency: 'idr', tax: 0 }))
    );
  });

  it('warns about a name already in the list', async () => {
    const user = userEvent.setup();
    render(<Products />);
    await user.click(screen.getByRole('button', { name: 'Tambah produk' }));
    await user.type(within(await screen.findByRole('dialog')).getByLabelText('Nama produk / jasa'), 'desain LOGO');
    expect(screen.getByRole('status')).toHaveTextContent('Sudah ada Desain logo di daftar.');
  });

  it('edits and deletes a product; staff cannot delete', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Products />);
    await user.click(screen.getByRole('button', { name: /Desain logo/ }));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/^PPN/)).toHaveValue(11);
    await user.click(within(dialog).getByRole('button', { name: 'Hapus' }));
    await user.click(await screen.findByRole('button', { name: 'Hapus' }));
    await waitFor(() => expect(deleteProduct).toHaveBeenCalledWith('p1'));
    unmount();

    role = 'staff';
    render(<Products />);
    await user.click(screen.getByRole('button', { name: /Hosting/ }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('button', { name: 'Hapus' })).not.toBeInTheDocument();
  });
});
