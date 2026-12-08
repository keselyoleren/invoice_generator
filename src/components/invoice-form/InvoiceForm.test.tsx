import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import InvoiceForm from './InvoiceForm';
import { OrgContext, OrgContextType } from '../../context/OrgContext';
import { CustomerContext } from '../../context/customers';
import { ProductContext } from '../../context/products';
import type { ProductRecord } from '../../types/product';
import type { Organization } from '../../types/organization';
import type { CustomerRecord } from '../../types/customer';
import type { InvoiceFormData } from '../../types/invoice';

vi.mock('../../config/firebase', () => ({ db: {}, auth: {} }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../services/invoiceNumber', () => ({
  peekNextInvoiceNumber: vi.fn(async () => 'INV/2026/12/0007'),
}));

const organization: Organization = {
  id: 'org1',
  name: 'Toko Sinar',
  email: 'halo@sinar.test',
  phone: '0811',
  address: 'Jl. Melati 1',
  logo: '',
  bankAccounts: [{ bank: 'BCA', accountNumber: '123456', accountName: 'Sinar' }],
  defaults: { currency: 'idr', language: 'id', notes: '', terms: 'Bayar 14 hari', dueDays: 14 },
  plan: 'free',
  ownerId: 'u1',
  createdAt: '',
  updatedAt: '',
  onboardingCompletedAt: 'x',
};

const savedCustomer: CustomerRecord = {
  id: 'c1',
  name: 'Warung Bu Rina',
  nameKey: 'warung bu rina',
  email: 'rina@warung.test',
  phone: '0812',
  address: 'Jl. Mawar 2',
  createdAt: 't',
  updatedAt: 't',
  createdBy: 'u1',
};

const savedProduct: ProductRecord = {
  id: 'p1',
  name: 'Desain logo, 3 konsep',
  nameKey: 'desain logo, 3 konsep',
  price: 2_500_000,
  currency: 'idr',
  tax: 11,
  createdAt: 't',
  updatedAt: 't',
  createdBy: 'u1',
};

const renderForm = (props: Partial<React.ComponentProps<typeof InvoiceForm>> = {}, org: Organization = organization) => {
  const value: OrgContextType = { status: 'ready', orgId: org.id, organization: org, role: 'owner', error: null, retry: () => {} };
  const onSubmit = vi.fn<(data: InvoiceFormData) => Promise<boolean>>(async () => true);
  const createCustomer = vi.fn(async (input: Partial<CustomerRecord>) => ({ ...savedCustomer, ...input, id: 'new1' }) as CustomerRecord);
  const customers = {
    customers: [savedCustomer],
    loading: false,
    getCustomer: () => undefined,
    createCustomer,
    updateCustomer: vi.fn(),
    deleteCustomer: vi.fn(),
    importCustomers: vi.fn(),
  };
  const createProduct = vi.fn(async (input: Partial<ProductRecord>) => ({ ...savedProduct, ...input, id: 'p2' }) as ProductRecord);
  const products = { products: [savedProduct], loading: false, createProduct, updateProduct: vi.fn(), deleteProduct: vi.fn() };
  render(
    <MemoryRouter>
      <OrgContext.Provider value={value}>
        <CustomerContext.Provider value={customers}>
          <ProductContext.Provider value={products}>
            <InvoiceForm onSubmit={onSubmit} {...props} />
          </ProductContext.Provider>
        </CustomerContext.Provider>
      </OrgContext.Provider>
    </MemoryRouter>
  );
  return { onSubmit, createCustomer, createProduct };
};

describe('InvoiceForm with a workspace', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts a new invoice from the workspace profile', () => {
    renderForm();
    expect(screen.getByText('Toko Sinar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ubah profil' })).toHaveAttribute('href', '/settings');
    expect(screen.queryByLabelText(/Nama Bisnis/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tanggal')).toHaveValue('2026-12-03');
    expect(screen.getByLabelText('Jatuh Tempo')).toHaveValue('2026-12-17');
    // Bank accounts are printed from the business snapshot, not copied into the notes.
    expect((document.getElementById('invoice-notes') as HTMLTextAreaElement).value).toBe('');
    expect((document.getElementById('invoice-terms') as HTMLTextAreaElement).value).toBe('Bayar 14 hari');
  });

  it('leaves the number empty for the automatic sequence and shows the next number', async () => {
    renderForm();
    const input = screen.getByLabelText('Nomor Invoice');
    expect(input).toHaveValue('');
    expect(input).not.toBeRequired();
    vi.useRealTimers();
    await waitFor(() => expect(input).toHaveAttribute('placeholder', 'INV/2026/12/0007'));
    expect(screen.getByText('Otomatis saat disimpan.')).toBeInTheDocument();
  });

  it('reports what is typed for the live preview', async () => {
    vi.useRealTimers();
    const onPreviewChange = vi.fn();
    renderForm({ onPreviewChange });
    fireEvent.change(screen.getByLabelText('Nama Pelanggan'), { target: { value: 'Warung Rina' } });
    await waitFor(() =>
      expect(onPreviewChange).toHaveBeenLastCalledWith(expect.objectContaining({ customer: expect.objectContaining({ name: 'Warung Rina' }) }))
    );
  });

  it('keeps the number of an existing invoice', () => {
    renderForm({ initialData: { invoiceNumber: 'INV-2026-5', business: { name: 'X', email: '', address: '' } } });
    expect(screen.getByLabelText('Nomor Invoice')).toHaveValue('INV-2026-5');
    expect(screen.getByText('Kosongkan untuk nomor otomatis.')).toBeInTheDocument();
  });

  it('keeps the business snapshot of an existing invoice and can refresh it', async () => {
    const initialData: Partial<InvoiceFormData> = {
      business: { name: 'Nama Lama', email: 'lama@test', address: 'Alamat lama' },
      notes: 'Catatan lama',
    };
    renderForm({ initialData });
    expect(screen.getByText('Nama Lama')).toBeInTheDocument();
    expect((document.getElementById('invoice-notes') as HTMLTextAreaElement).value).toBe('Catatan lama');

    vi.useRealTimers();
    await userEvent.click(screen.getByRole('button', { name: /Pakai profil bisnis terbaru/ }));
    expect(screen.getByText('Toko Sinar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pakai profil bisnis terbaru/ })).not.toBeInTheDocument();
  });

  it('does not offer a refresh when the snapshot is current', () => {
    const business = {
      name: 'Toko Sinar', email: 'halo@sinar.test', address: 'Jl. Melati 1', phone: '0811', logo: '',
      bankAccounts: [{ bank: 'BCA', accountNumber: '123456', accountName: 'Sinar' }], qris: '',
    };
    renderForm({ initialData: { business } });
    expect(screen.queryByRole('button', { name: /Pakai profil bisnis terbaru/ })).not.toBeInTheDocument();
  });

  it('offers the payment details to an invoice made before they were part of the business', () => {
    renderForm({ initialData: { business: { name: 'Toko Sinar', email: 'halo@sinar.test', address: 'Jl. Melati 1', phone: '0811', logo: '' } } });
    expect(screen.getByRole('button', { name: /Pakai profil bisnis terbaru/ })).toBeInTheDocument();
  });

  it('keeps empty notes on an existing invoice instead of refilling them', () => {
    renderForm({ initialData: { notes: '', business: { name: 'X', email: '', address: '' } } });
    expect((document.getElementById('invoice-notes') as HTMLTextAreaElement).value).toBe('');
  });
});

describe('InvoiceForm input', () => {
  beforeEach(() => window.localStorage.clear());

  const fillItem = async (user: ReturnType<typeof userEvent.setup>, price: string) => {
    await user.type(screen.getByLabelText('Deskripsi'), 'Mug keramik');
    await user.clear(screen.getByLabelText('Harga'));
    await user.type(screen.getByLabelText('Harga'), price);
  };

  it('formats prices with thousand separators and totals them', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillItem(user, '1500000');
    expect(screen.getByLabelText('Harga')).toHaveValue('1.500.000');
    expect(screen.getByTestId('totals-bar')).toHaveTextContent(/Total\s*Rp\s1\.500\.000/);
  });

  it('fills an item from a saved product', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText('Deskripsi'), 'logo');
    await user.click(await screen.findByRole('option', { name: /Desain logo, 3 konsep/ }));
    expect(screen.getByLabelText('Deskripsi')).toHaveValue('Desain logo, 3 konsep');
    expect(screen.getByLabelText('Harga')).toHaveValue('2.500.000');
    expect(screen.getByLabelText('PPN %')).toHaveValue(11);
    // Already a product: nothing to save.
    expect(screen.queryByRole('button', { name: 'Simpan ke Produk' })).not.toBeInTheDocument();
  });

  it('saves a typed item as a product without saving the invoice', async () => {
    const user = userEvent.setup();
    const { onSubmit, createProduct } = renderForm();
    await fillItem(user, '25000');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Simpan ke Produk' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Nama produk / jasa')).toHaveValue('Mug keramik');
    expect(within(dialog).getByLabelText('Harga satuan')).toHaveValue('25.000');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(createProduct).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mug keramik', price: 25000, currency: 'idr', tax: 0 })));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows what is missing instead of saving', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Simpan Invoice' }));
    expect(await screen.findByText('Isi nama pelanggan.')).toBeInTheDocument();
    expect(screen.getByText('Isi deskripsi item.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('fills the customer from the customer list and links the invoice', async () => {
    const user = userEvent.setup();
    const { onSubmit, createCustomer } = renderForm();
    await user.type(screen.getByLabelText('Nama Pelanggan'), 'rina');
    await user.click(await screen.findByRole('option', { name: /Warung Bu Rina/ }));
    expect(screen.getByLabelText(/^Email/)).toHaveValue('rina@warung.test');
    await fillItem(user, '25000');
    await user.click(screen.getByRole('button', { name: 'Simpan Invoice' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const data = onSubmit.mock.calls[0][0] as InvoiceFormData;
    expect(data.customerId).toBe('c1');
    expect(data.customer).toMatchObject({ name: 'Warung Bu Rina', address: 'Jl. Mawar 2' });
    expect(data.items[0]).toMatchObject({ description: 'Mug keramik', quantity: 1, price: 25000 });
    expect(createCustomer).not.toHaveBeenCalled();
  });

  it('adds a new customer to the list when saving', async () => {
    const user = userEvent.setup();
    const { onSubmit, createCustomer } = renderForm();
    await user.type(screen.getByLabelText('Nama Pelanggan'), 'Toko Baru');
    await user.keyboard('{Escape}');
    expect(screen.getByLabelText('Simpan ke daftar pelanggan')).toBeChecked();
    await fillItem(user, '1000');
    await user.click(screen.getByRole('button', { name: 'Simpan Invoice' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(createCustomer).toHaveBeenCalledWith(expect.objectContaining({ name: 'Toko Baru' }));
    expect((onSubmit.mock.calls[0][0] as InvoiceFormData).customerId).toBe('new1');
  });

  it('keeps unsaved input in this browser and offers it back', async () => {
    const user = userEvent.setup();
    renderForm({ draftKey: 'new' });
    await user.type(screen.getByLabelText('Nama Pelanggan'), 'Pak Budi');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(window.localStorage.getItem('tagihin:invoice-draft:org1:new')).toContain('Pak Budi'), { timeout: 2000 });

    document.body.innerHTML = '';
    renderForm({ draftKey: 'new' });
    expect(screen.getByLabelText('Nama Pelanggan')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Pulihkan' }));
    expect(screen.getByLabelText('Nama Pelanggan')).toHaveValue('Pak Budi');
  });

  it('asks for the down payment of a DP invoice', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'DP / Sebagian' }));
    const pct = screen.getByLabelText('Persentase');
    fireEvent.change(pct, { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: 'Simpan Invoice' }));
    expect(await screen.findByText('Isi persentase DP antara 1 dan 100.')).toBeInTheDocument();
  });
});
