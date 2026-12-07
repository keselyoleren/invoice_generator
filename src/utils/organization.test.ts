import { describe, expect, it } from 'vitest';
import {
  addDays,
  businessFromOrganization,
  newInvoiceDefaults,
  normalizeProfile,
  profileFromOrganization,
  sameBusiness,
  usableBankAccounts,
  validateProfile,
} from './organization';
import type { Organization } from '../types/organization';

const org: Partial<Organization> = {
  name: 'Klei Mate',
  email: 'k@example.com',
  phone: '0812',
  address: 'Jogja',
  logo: 'data:image/png;base64,AA',
  bankAccounts: [{ bank: 'BCA', accountNumber: '4400136641', accountName: 'Rida' }],
  defaults: { currency: 'idr', language: 'id', notes: '', terms: 'DP 50%', dueDays: 14 },
};

describe('addDays', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDays('2026-02-20', 10)).toBe('2026-03-02');
    expect(addDays('2026-12-03', 0)).toBe('2026-12-03');
  });
});

describe('usableBankAccounts', () => {
  it('keeps accounts with a bank and a number, trimmed', () => {
    expect(
      usableBankAccounts([
        { bank: ' BCA ', accountNumber: '123 ', accountName: ' Rida' },
        { bank: 'Mandiri', accountNumber: '456', accountName: '' },
        { bank: '', accountNumber: '', accountName: 'x' },
      ])
    ).toEqual([
      { bank: 'BCA', accountNumber: '123', accountName: 'Rida' },
      { bank: 'Mandiri', accountNumber: '456', accountName: '' },
    ]);
    expect(usableBankAccounts(undefined)).toEqual([]);
  });
});

describe('business snapshot', () => {
  it('carries the bank accounts and QRIS of the workspace', () => {
    expect(businessFromOrganization({ ...org, qris: 'asset:o/q1' })).toEqual({
      name: 'Klei Mate',
      email: 'k@example.com',
      address: 'Jogja',
      phone: '0812',
      logo: 'data:image/png;base64,AA',
      bankAccounts: [{ bank: 'BCA', accountNumber: '4400136641', accountName: 'Rida' }],
      qris: 'asset:o/q1',
      signature: '',
      stamp: '',
      signerName: '',
      signerTitle: '',
    });
  });

  it('carries who signs: signature, stamp, name and position (F4-03)', () => {
    const b = businessFromOrganization({ ...org, signature: 'asset:o/s1', stamp: 'asset:o/c1', signerName: 'Rida', signerTitle: 'Owner' });
    expect(b).toMatchObject({ signature: 'asset:o/s1', stamp: 'asset:o/c1', signerName: 'Rida', signerTitle: 'Owner' });
    expect(sameBusiness({ ...b, signature: '' }, b)).toBe(false);
    expect(sameBusiness({ ...b, signerTitle: 'Direktur' }, b)).toBe(false);
  });

  it('compares snapshots by what they print', () => {
    const latest = businessFromOrganization(org);
    expect(sameBusiness({ ...latest }, latest)).toBe(true);
    // An invoice from before F4-02 has no payment fields.
    expect(sameBusiness({ name: 'Klei Mate', email: 'k@example.com', address: 'Jogja', phone: '0812', logo: 'data:image/png;base64,AA' }, latest)).toBe(false);
    expect(sameBusiness({ ...latest, bankAccounts: [] }, latest)).toBe(false);
    expect(sameBusiness({ ...latest, qris: 'asset:o/q2' }, latest)).toBe(false);
    expect(sameBusiness(businessFromOrganization({ name: 'X' }), { name: 'X', email: '', address: '' })).toBe(true);
  });
});

describe('newInvoiceDefaults', () => {
  it('takes business, language, terms and due date from the workspace', () => {
    expect(newInvoiceDefaults(org, '2026-12-03')).toEqual({
      business: businessFromOrganization(org),
      currency: 'idr',
      language: 'id',
      // Bank accounts are printed from `business`, not repeated in the notes.
      notes: '',
      terms: 'DP 50%',
      date: '2026-12-03',
      dueDate: '2026-12-17',
    });
  });

  it('uses the default notes', () => {
    const d = newInvoiceDefaults({ ...org, defaults: { ...org.defaults!, notes: 'Bayar tunai' } }, '2026-12-03');
    expect(d.notes).toBe('Bayar tunai');
  });

  it('copes with a workspace missing optional fields', () => {
    const d = newInvoiceDefaults({ name: 'X' }, '2026-12-03');
    expect(d).toMatchObject({ currency: 'idr', language: 'id', notes: '', terms: '', dueDate: '2027-01-02' });
  });
});

describe('profile helpers', () => {
  it('fills missing fields when reading a workspace', () => {
    const p = profileFromOrganization({ name: 'X' });
    expect(p.bankAccounts).toEqual([]);
    expect(p.defaults.dueDays).toBe(30);
  });

  it('trims values and drops empty bank rows', () => {
    const p = normalizeProfile({
      ...profileFromOrganization(org),
      name: '  Klei Mate ',
      bankAccounts: [
        { bank: ' BCA ', accountNumber: '4400 1366 41', accountName: ' Rida ' },
        { bank: '', accountNumber: ' ', accountName: '' },
      ],
    });
    expect(p.name).toBe('Klei Mate');
    expect(p.bankAccounts).toEqual([{ bank: 'BCA', accountNumber: '4400136641', accountName: 'Rida' }]);
  });

  it('validates required name, email format, due days and complete bank rows', () => {
    const base = profileFromOrganization(org);
    expect(validateProfile(base)).toEqual({});
    expect(validateProfile({ ...base, name: ' ' }).name).toBeDefined();
    expect(validateProfile({ ...base, email: 'bukan-email' }).email).toBeDefined();
    expect(validateProfile({ ...base, defaults: { ...base.defaults, dueDays: -1 } }).dueDays).toBeDefined();
    expect(validateProfile({ ...base, bankAccounts: [{ bank: 'BCA', accountNumber: '', accountName: '' }] })['bank.0']).toBeDefined();
    expect(validateProfile({ ...base, bankAccounts: [{ bank: 'BCA', accountNumber: 'abc', accountName: 'R' }] })['bank.0']).toBeDefined();
    expect(validateProfile({ ...base, bankAccounts: [{ bank: '', accountNumber: '', accountName: '' }] })).toEqual({});
  });
});
