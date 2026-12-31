/**
 * What a new invoice takes from the workspace profile. Shared by the app and
 * Cloud Functions (orders from the sheet).
 *
 * Self-contained on purpose: functions/ compiles this file on its own.
 */

export const DEFAULT_DUE_DAYS = 30;

interface BankAccount {
  bank: string;
  accountNumber: string;
  accountName: string;
}

/** Same shape as Business in src/types/invoice.ts, with every field filled in. */
interface BusinessSnapshot {
  name: string;
  email: string;
  address: string;
  phone: string;
  logo: string;
  bankAccounts: BankAccount[];
  qris: string;
  signature: string;
  stamp: string;
  signerName: string;
  signerTitle: string;
}

/** The parts of a workspace document that are printed on invoices. */
export type BusinessProfile = Partial<BusinessSnapshot>;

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
export const businessFromOrganization = (org: BusinessProfile): BusinessSnapshot => ({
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

/** YYYY-MM-DD `days` after `date` (YYYY-MM-DD), computed in UTC so time zones cannot shift it. */
export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
