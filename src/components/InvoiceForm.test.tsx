import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import InvoiceForm from './InvoiceForm';
import { OrgContext, OrgContextType } from '../context/OrgContext';
import type { Organization } from '../types/organization';
import type { InvoiceFormData } from '../types/invoice';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));
vi.mock('../services/invoiceNumber', () => ({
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

const renderForm = (props: Partial<React.ComponentProps<typeof InvoiceForm>> = {}, org: Organization = organization) => {
  const value: OrgContextType = { status: 'ready', orgId: org.id, organization: org, role: 'owner', error: null, retry: () => {} };
  const onSubmit = vi.fn();
  render(
    <MemoryRouter>
      <OrgContext.Provider value={value}>
        <InvoiceForm onSubmit={onSubmit} selectedTemplate="modern" onTemplateChange={() => {}} {...props} />
      </OrgContext.Provider>
    </MemoryRouter>
  );
  return { onSubmit };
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
    expect(screen.getByText('Jl. Melati 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ubah di Pengaturan/ })).toHaveAttribute('href', '/settings');
    expect(screen.queryByLabelText(/Nama Bisnis/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tanggal')).toHaveValue('2026-12-03');
    expect(screen.getByLabelText('Jatuh Tempo')).toHaveValue('2026-12-17');
    expect((document.getElementById('invoice-notes') as HTMLTextAreaElement).value).toBe('Transfer bank:\nBCA 123456 a.n. Sinar');
    expect((document.getElementById('invoice-terms') as HTMLTextAreaElement).value).toBe('Bayar 14 hari');
  });

  it('leaves the number empty for the automatic sequence and shows the next number', async () => {
    renderForm();
    const input = screen.getByLabelText('Nomor Invoice');
    expect(input).toHaveValue('');
    expect(input).not.toBeRequired();
    vi.useRealTimers();
    expect(input).toHaveAttribute('placeholder', 'Otomatis');
    expect(await screen.findByText('INV/2026/12/0007')).toBeInTheDocument();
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
    renderForm({ initialData: { business: { name: 'Toko Sinar', email: 'halo@sinar.test', address: 'Jl. Melati 1', phone: '0811', logo: '' } } });
    expect(screen.queryByRole('button', { name: /Pakai profil bisnis terbaru/ })).not.toBeInTheDocument();
  });

  it('keeps empty notes on an existing invoice instead of refilling them', () => {
    renderForm({ initialData: { notes: '', business: { name: 'X', email: '', address: '' } } });
    expect((document.getElementById('invoice-notes') as HTMLTextAreaElement).value).toBe('');
  });
});
