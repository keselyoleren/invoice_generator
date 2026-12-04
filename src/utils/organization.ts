import { normalizeMessages } from './messages';
import type { Business, Invoice } from '../types/invoice';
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
  defaults: { currency: 'idr', language: 'id', notes: '', terms: '', dueDays: DEFAULT_DUE_DAYS },
  numbering: { ...DEFAULT_NUMBERING },
  messages: { whatsapp: '', emailSubject: '', emailBody: '' },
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

/** Payment instructions for the invoice notes, built from the workspace's bank accounts. */
export const buildPaymentNotes = (accounts: BankAccount[], language: Invoice['language']): string => {
  const usable = accounts.filter(a => a.bank && a.accountNumber);
  if (usable.length === 0) return '';
  const heading = language === 'en' ? 'Bank transfer:' : 'Transfer bank:';
  const on = language === 'en' ? 'account name' : 'a.n.';
  return [heading, ...usable.map(a => `${a.bank} ${a.accountNumber}${a.accountName ? ` ${on} ${a.accountName}` : ''}`)].join('\n');
};

/** The business details printed on an invoice (snapshot taken when the invoice is made). */
export const businessFromOrganization = (org: Partial<Organization>): Business => ({
  name: org.name ?? '',
  email: org.email ?? '',
  address: org.address ?? '',
  phone: org.phone ?? '',
  logo: org.logo ?? '',
});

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
    notes: profile.defaults.notes || buildPaymentNotes(profile.bankAccounts, language),
    terms,
    date: today,
    dueDate: addDays(today, dueDays),
  };
};
