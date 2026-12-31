import type { BankAccount, Invoice } from './invoice';

export type { BankAccount } from './invoice';

export type MemberRole = 'owner' | 'admin' | 'staff' | 'viewer';
export type Plan = 'free' | 'pro' | 'business';

export interface OrganizationDefaults {
  currency: Invoice['currency'];
  language: Invoice['language'];
  notes: string;
  terms: string;
  /** Days between invoice date and due date. */
  dueDays: number;
}

export interface InvoiceNumbering {
  /** e.g. INV/{YYYY}/{MM}/{SEQ:4} */
  format: string;
  /** When the sequence starts again at 1. */
  reset: 'yearly' | 'monthly' | 'never';
}

/** Texts used when sending invoices (F5-04); empty or missing means the default. */
export interface MessageTemplates {
  whatsapp: string;
  emailSubject: string;
  emailBody: string;
  /** WhatsApp payment reminder for an invoice still owed (sent from the user's own WhatsApp). */
  reminder: string;
}

export interface Organization {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  logo: string;
  bankAccounts: BankAccount[];
  /** QRIS payment image as an asset ref (F4-02); empty or missing for none. */
  qris?: string;
  /** Signature image as an asset ref (F4-03); empty or missing for none. */
  signature?: string;
  /** Company stamp (cap) image as an asset ref (F4-03); empty or missing for none. */
  stamp?: string;
  /** Who signs invoices and their position, printed under the signature (F4-03). */
  signerName?: string;
  signerTitle?: string;
  defaults: OrganizationDefaults;
  /** Missing on workspaces created before numbering existed: DEFAULT_NUMBERING applies. */
  numbering?: InvoiceNumbering;
  messages?: Partial<MessageTemplates>;
  plan: Plan;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  /** Set when an owner/admin finished (or skipped) the onboarding wizard. */
  onboardingCompletedAt?: string;
  /** Set once inline/legacy logos of the workspace and its invoices were moved into assets. */
  logoMigratedAt?: string;
  /** Set once invoice statuses of earlier versions were rewritten to the current codes (F2-08). */
  statusMigratedAt?: string;
  /** Set where a development version moved all down payments into payment records; cleared by repairMovedDownPayments. */
  paymentsMigratedAt?: string;
}

/** The part of a workspace that owners and admins edit in Settings and onboarding. */
export type OrganizationProfile = Pick<
  Organization,
  'name' | 'email' | 'phone' | 'address' | 'logo' | 'bankAccounts' | 'defaults'
> & {
  qris: string;
  signature: string;
  stamp: string;
  signerName: string;
  signerTitle: string;
  numbering: InvoiceNumbering;
  messages: MessageTemplates;
};

export interface Member {
  role: MemberRole;
  email: string;
  displayName: string;
  joinedAt: string;
}

export interface UserProfile {
  activeOrgId: string;
  email: string;
  displayName: string;
  createdAt: string;
  /** Set once the user's invoices in the legacy top-level `invoices` collection were copied into the workspace. */
  legacyMigratedAt?: string;
}

export const ROLES_THAT_CAN_EDIT: MemberRole[] = ['owner', 'admin', 'staff'];
export const ROLES_THAT_CAN_DELETE: MemberRole[] = ['owner', 'admin'];
