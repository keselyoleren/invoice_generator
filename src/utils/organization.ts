import { normalizeMessages } from './messages';
import type { Business } from '../types/invoice';
import type { BankAccount, Organization, OrganizationProfile } from '../types/organization';
import { DEFAULT_NUMBERING, normalizeNumbering, validateNumbering } from './invoiceNumber';

export const DEFAULT_DUE_DAYS = 30;
export const MAX_BANK_ACCOUNTS = 5;

export const emptyBankAccount = (): BankAccount => ({ bank: '', accountNumber: '', accountName: '' });

export const emptyProfile = (): OrganizationProfile => ({
  name: '',
  email: '',
  phone: '',
  address: '',
  logo: '',
  bankAccounts: [],
  qris: '',
  signature: '',
  stamp: '',
  signerName: '',
  signerTitle: '',
  defaults: { currency: 'idr', language: 'id', notes: '', terms: '', dueDays: DEFAULT_DUE_DAYS },
  numbering: { ...DEFAULT_NUMBERING },
  messages: { whatsapp: '', emailSubject: '', emailBody: '', reminder: '' },
});

/** Editable copy of a workspace's profile, with missing fields filled in. */
export const profileFromOrganization = (org: Partial<Organization> | null | undefined): OrganizationProfile => {
  const base = emptyProfile();
  if (!org) return base;
  return {
    name: org.name ?? '',
    email: org.email ?? '',
    phone: org.phone ?? '',
    address: org.address ?? '',
    logo: org.logo ?? '',
    bankAccounts: (org.bankAccounts ?? []).map(a => ({ ...a })),
    qris: org.qris ?? '',
    signature: org.signature ?? '',
    stamp: org.stamp ?? '',
    signerName: org.signerName ?? '',
    signerTitle: org.signerTitle ?? '',
    defaults: { ...base.defaults, ...(org.defaults ?? {}) },
    numbering: normalizeNumbering(org.numbering),
    messages: { ...base.messages, ...(org.messages ?? {}) },
  };
};

const isBlankAccount = (a: BankAccount) => !a.bank.trim() && !a.accountNumber.trim() && !a.accountName.trim();

/** Trims text and drops bank accounts left completely empty. */
export const normalizeProfile = (p: OrganizationProfile): OrganizationProfile => ({
  name: p.name.trim(),
  email: p.email.trim(),
  phone: p.phone.trim(),
  address: p.address.trim(),
  logo: p.logo,
  bankAccounts: p.bankAccounts
    .filter(a => !isBlankAccount(a))
    .map(a => ({ bank: a.bank.trim(), accountNumber: a.accountNumber.replace(/\s+/g, ''), accountName: a.accountName.trim() })),
  qris: p.qris,
  signature: p.signature,
  stamp: p.stamp,
  signerName: p.signerName.trim(),
  signerTitle: p.signerTitle.trim(),
  defaults: {
    ...p.defaults,
    notes: p.defaults.notes.trim(),
    terms: p.defaults.terms.trim(),
    dueDays: Math.round(p.defaults.dueDays),
  },
  numbering: normalizeNumbering(p.numbering),
  messages: normalizeMessages(p.messages),
});

export type ProfileErrors = Partial<Record<'name' | 'email' | 'dueDays' | 'numbering' | `bank.${number}`, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateProfile = (p: OrganizationProfile): ProfileErrors => {
  const errors: ProfileErrors = {};
  if (!p.name.trim()) errors.name = 'Nama bisnis wajib diisi.';
  if (p.email.trim() && !EMAIL_RE.test(p.email.trim())) errors.email = 'Format email tidak valid.';
  const due = p.defaults.dueDays;
  if (!Number.isFinite(due) || due < 0 || due > 365) errors.dueDays = 'Isi antara 0 dan 365 hari.';
  const numberingError = validateNumbering(p.numbering);
  if (numberingError) errors.numbering = numberingError;
  p.bankAccounts.forEach((a, i) => {
    if (isBlankAccount(a)) return;
    if (!a.bank.trim() || !a.accountNumber.trim() || !a.accountName.trim()) {
      errors[`bank.${i}`] = 'Lengkapi nama bank, nomor rekening, dan atas nama.';
    } else if (!/^[0-9-]{4,30}$/.test(a.accountNumber.replace(/\s+/g, ''))) {
      errors[`bank.${i}`] = 'Nomor rekening hanya boleh berisi angka.';
    }
  });
  return errors;
};

/** Accounts with at least a bank and a number: the ones worth printing on an invoice. */
export const usableBankAccounts = (accounts: BankAccount[] | undefined): BankAccount[] =>
  (accounts ?? [])
    .filter(a => a.bank?.trim() && a.accountNumber?.trim())
    .map(a => ({ bank: a.bank.trim(), accountNumber: a.accountNumber.trim(), accountName: (a.accountName ?? '').trim() }));

/**
 * The business details printed on an invoice (snapshot taken when the invoice
 * is made), including where to pay: the bank accounts and QRIS (F4-02), and
 * who signs it: the signature, company stamp and signer (F4-03).
 */
export const businessFromOrganization = (org: Partial<Organization>): Business => ({
  name: org.name ?? '',
  email: org.email ?? '',
  address: org.address ?? '',
  phone: org.phone ?? '',
  logo: org.logo ?? '',
  bankAccounts: usableBankAccounts(org.bankAccounts),
  qris: org.qris ?? '',
  signature: org.signature ?? '',
  stamp: org.stamp ?? '',
  signerName: org.signerName ?? '',
  signerTitle: org.signerTitle ?? '',
});

/** True when two business snapshots print the same (missing and empty count as equal). */
export const sameBusiness = (a: Business, b: Business): boolean =>
  (['name', 'email', 'phone', 'address', 'logo', 'qris', 'signature', 'stamp', 'signerName', 'signerTitle'] as const).every(k => (a[k] ?? '') === (b[k] ?? '')) &&
  JSON.stringify(usableBankAccounts(a.bankAccounts)) === JSON.stringify(usableBankAccounts(b.bankAccounts));

/** YYYY-MM-DD `days` after `date` (YYYY-MM-DD), computed in UTC so time zones cannot shift it. */
export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Starting values for a new invoice, taken from the workspace profile. */
export const newInvoiceDefaults = (org: Partial<Organization>, today: string) => {
  const profile = profileFromOrganization(org);
  const { currency, language, terms, dueDays } = profile.defaults;
  return {
    business: businessFromOrganization(org),
    currency,
    language,
    // Bank accounts and QRIS are part of `business` and printed in their own block.
    notes: profile.defaults.notes,
    terms,
    date: today,
    dueDate: addDays(today, dueDays),
  };
};
