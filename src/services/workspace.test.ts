import { describe, expect, it } from 'vitest';
import { buildOrganizationSeed } from './workspace';
import type { Invoice } from '../types/invoice';

const user = { uid: 'u1', email: 'owner@example.com', displayName: 'Rina' };
const NOW = '2026-12-03T00:00:00.000Z';

const invoice = (o: Partial<Invoice>): Invoice =>
  ({
    id: 'x',
    invoiceNumber: 'INV',
    date: '2026-01-01',
    dueDate: '2026-01-31',
    customer: { name: '', email: '', address: '' },
    business: { name: 'Lama', email: 'lama@example.com', address: 'Jl. Lama' },
    items: [],
    status: 'Lunas',
    subtotal: 0,
    taxTotal: 0,
    total: 0,
    currency: 'idr',
    language: 'id',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...o,
  }) as Invoice;

describe('buildOrganizationSeed', () => {
  it('starts a new user from their account details', () => {
    const seed = buildOrganizationSeed(user, [], NOW);
    expect(seed).toMatchObject({
      name: 'Rina',
      email: 'owner@example.com',
      plan: 'free',
      ownerId: 'u1',
      createdAt: NOW,
      updatedAt: NOW,
      bankAccounts: [],
      defaults: { currency: 'idr', language: 'id', notes: '', terms: '', dueDays: 30 },
    });
  });

  it('falls back to a generic name without a display name', () => {
    expect(buildOrganizationSeed({ ...user, displayName: null }, [], NOW).name).toBe('Workspace Saya');
  });

  it('reuses the business details of the most recent invoice', () => {
    const seed = buildOrganizationSeed(
      user,
      [
        invoice({ createdAt: '2026-01-01T00:00:00.000Z' }),
        invoice({
          createdAt: '2026-06-01T00:00:00.000Z',
          date: '2026-06-01',
          dueDate: '2026-06-15',
          business: { name: 'Klei Mate', email: 'k@example.com', address: 'Jogja', phone: '0812', logo: 'data:image/png;base64,AA' },
          notes: 'Transfer BCA',
          terms: 'DP 50%',
          currency: 'usd',
          language: 'en',
        }),
      ],
      NOW
    );
    expect(seed).toMatchObject({
      name: 'Klei Mate',
      email: 'k@example.com',
      phone: '0812',
      address: 'Jogja',
      logo: 'data:image/png;base64,AA',
      defaults: { currency: 'usd', language: 'en', notes: 'Transfer BCA', terms: 'DP 50%', dueDays: 14 },
    });
  });

  it('uses 30 due days when the latest invoice has no usable dates', () => {
    const seed = buildOrganizationSeed(user, [invoice({ date: '2026-01-31', dueDate: '2026-01-01' })], NOW);
    expect(seed.defaults.dueDays).toBe(30);
  });
});
