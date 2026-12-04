import { describe, expect, it } from 'vitest';
import {
  addDays,
  buildPaymentNotes,
  newInvoiceDefaults,
  normalizeProfile,
  profileFromOrganization,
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

describe('buildPaymentNotes', () => {
  it('lists usable accounts in the invoice language', () => {
    const accounts = [
      { bank: 'BCA', accountNumber: '123', accountName: 'Rida' },
      { bank: 'Mandiri', accountNumber: '456', accountName: '' },
      { bank: '', accountNumber: '', accountName: 'x' },
    ];
    expect(buildPaymentNotes(accounts, 'id')).toBe('Transfer bank:\nBCA 123 a.n. Rida\nMandiri 456');
    expect(buildPaymentNotes(accounts, 'en')).toBe('Bank transfer:\nBCA 123 account name Rida\nMandiri 456');
  });

  it('is empty without accounts', () => {
    expect(buildPaymentNotes([], 'id')).toBe('');
  });
});

describe('newInvoiceDefaults', () => {
  it('takes business, language, terms and due date from the workspace', () => {
    expect(newInvoiceDefaults(org, '2026-12-03')).toEqual({
      business: { name: 'Klei Mate', email: 'k@example.com', address: 'Jogja', phone: '0812', logo: 'data:image/png;base64,AA' },
      currency: 'idr',
      language: 'id',
      notes: 'Transfer bank:\nBCA 4400136641 a.n. Rida',
      terms: 'DP 50%',
      date: '2026-12-03',
      dueDate: '2026-12-17',
    });
  });

  it('prefers the default notes over generated bank notes', () => {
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
