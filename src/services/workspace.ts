import {
  collection,
  doc,
  Firestore,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { Invoice } from '../types/invoice';
import { SERVER_TOTAL_FIELDS } from '../../shared/invoiceTotals';
import { normalizeStatus } from '../../shared/invoiceStatus';
import type { Member, Organization, UserProfile } from '../types/organization';

export interface WorkspaceUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

/** Firestore paths of the workspace data model. Keep in sync with firestore.rules. */
export const paths = {
  user: (uid: string) => `users/${uid}`,
  organizations: () => 'organizations',
  organization: (orgId: string) => `organizations/${orgId}`,
  member: (orgId: string, uid: string) => `organizations/${orgId}/members/${uid}`,
  invoices: (orgId: string) => `organizations/${orgId}/invoices`,
  invoice: (orgId: string, id: string) => `organizations/${orgId}/invoices/${id}`,
  payments: (orgId: string, invoiceId: string) => `organizations/${orgId}/invoices/${invoiceId}/payments`,
  payment: (orgId: string, invoiceId: string, id: string) => `organizations/${orgId}/invoices/${invoiceId}/payments/${id}`,
  claims: (orgId: string, invoiceId: string) => `organizations/${orgId}/invoices/${invoiceId}/claims`,
  customers: (orgId: string) => `organizations/${orgId}/customers`,
  customer: (orgId: string, id: string) => `organizations/${orgId}/customers/${id}`,
  products: (orgId: string) => `organizations/${orgId}/products`,
  product: (orgId: string, id: string) => `organizations/${orgId}/products/${id}`,
  orderSheet: (orgId: string) => `organizations/${orgId}/settings/orderSheet`,
  orderImports: (orgId: string) => `organizations/${orgId}/orderImports`,
  orderImport: (orgId: string, id: string) => `organizations/${orgId}/orderImports/${id}`,
  legacyInvoices: () => 'invoices',
};

const BATCH_LIMIT = 400;
const DEFAULT_DUE_DAYS = 30;

type OrganizationData = Omit<Organization, 'id'>;
type LegacyInvoice = Invoice & { userId?: string };

const daysBetween = (from: string, to: string) => {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Number.isFinite(ms) ? Math.round(ms / 86_400_000) : NaN;
};

/**
 * Initial workspace profile. When the user already has invoices, the business
 * details, notes, terms, currency and language of the most recent one are reused
 * so nothing has to be typed again.
 */
export const buildOrganizationSeed = (
  user: WorkspaceUser,
  legacyInvoices: LegacyInvoice[],
  now: string
): OrganizationData => {
  const latest = [...legacyInvoices].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
  const business = latest?.business;
  const dueDays = latest ? daysBetween(latest.date, latest.dueDate) : NaN;

  return {
    // Lengths are capped to what firestore.rules accept.
    name: (business?.name?.trim() || user.displayName?.trim() || 'Workspace Saya').slice(0, 120),
    email: (business?.email || user.email || '').slice(0, 320),
    phone: (business?.phone || '').slice(0, 60),
    address: (business?.address || '').slice(0, 1000),
    logo: business?.logo || '',
    bankAccounts: [],
    defaults: {
      // The first app version stored currency in upper case.
      currency: String(latest?.currency || '').toLowerCase() === 'usd' ? 'usd' : 'idr',
      language: latest?.language === 'en' ? 'en' : 'id',
      notes: (latest?.notes || '').slice(0, 5000),
      terms: (latest?.terms || '').slice(0, 5000),
      dueDays: dueDays > 0 && dueDays <= 365 ? dueDays : DEFAULT_DUE_DAYS,
    },
    plan: 'free',
    ownerId: user.uid,
    createdAt: now,
    updatedAt: now,
  };
};

export const loadLegacyInvoices = async (db: Firestore, uid: string): Promise<LegacyInvoice[]> => {
  const snap = await getDocs(query(collection(db, paths.legacyInvoices()), where('userId', '==', uid)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }) as LegacyInvoice);
};

/** True when `uid` is a member of `orgId`. */
const isMemberOf = async (db: Firestore, orgId: string, uid: string) => {
  try {
    return (await getDoc(doc(db, paths.member(orgId, uid)))).exists();
  } catch {
    return false;
  }
};

/**
 * Returns the user's active workspace, creating one (with the user as owner)
 * when there is none. Safe against two tabs signing in at once: creation runs in
 * a transaction on the user's profile.
 */
export const ensureWorkspace = async (
  db: Firestore,
  user: WorkspaceUser,
  seed: () => Promise<OrganizationData>
): Promise<{ orgId: string; created: boolean }> => {
  const userRef = doc(db, paths.user(user.uid));
  const existing = (await getDoc(userRef)).data() as UserProfile | undefined;
  if (existing?.activeOrgId && (await isMemberOf(db, existing.activeOrgId, user.uid))) {
    return { orgId: existing.activeOrgId, created: false };
  }

  const orgData = await seed();
  const orgRef = doc(collection(db, paths.organizations()));

  return runTransaction(db, async tx => {
    const current = (await tx.get(userRef)).data() as UserProfile | undefined;
    if (current?.activeOrgId && current.activeOrgId !== existing?.activeOrgId) {
      // Another tab created the workspace in the meantime.
      return { orgId: current.activeOrgId, created: false };
    }

    const member: Member = {
      role: 'owner',
      email: user.email || '',
      displayName: user.displayName || '',
      joinedAt: orgData.createdAt,
    };
    const profile: UserProfile = {
      activeOrgId: orgRef.id,
      email: user.email || '',
      displayName: user.displayName || '',
      createdAt: current?.createdAt || orgData.createdAt,
      ...(current?.legacyMigratedAt ? { legacyMigratedAt: current.legacyMigratedAt } : {}),
    };

    tx.set(orgRef, orgData);
    tx.set(doc(db, paths.member(orgRef.id, user.uid)), member);
    tx.set(userRef, profile);
    return { orgId: orgRef.id, created: true };
  });
};

/** Fields a workspace invoice may have. Keep in sync with `invoiceKeys()` in firestore.rules. */
// publicToken and template are left out on purpose: the first app version stored
// its own `template` values, and a copied invoice starts without a public link.
export const INVOICE_FIELDS = [
  'invoiceNumber', 'invoiceNumberKey', 'date', 'dueDate', 'customer', 'customerId', 'business', 'items', 'notes', 'terms',
  'status', 'subtotal', 'taxTotal', 'total', 'downPaymentMode', 'downPaymentPercentage', 'downPaymentAmount',
  'balanceDue', 'invoiceType', 'parentInvoiceId', 'parentInvoiceNumber', 'currency', 'language',
  'createdAt', 'updatedAt', 'createdBy', 'migratedFromLegacyAt',
] as const;

const serverFields = new Set<string>(SERVER_TOTAL_FIELDS);

/**
 * Brings a legacy invoice in line with the current shape: only known fields
 * (totals excluded: the server computes them once the invoice is copied),
 * lower-case currency (the first app version stored 'IDR'/'USD'), current status
 * codes (see normalizeStatus) and required fields filled in.
 */
export const sanitizeLegacyInvoice = (inv: LegacyInvoice, now: string): Record<string, unknown> => {
  const source = inv as unknown as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const key of INVOICE_FIELDS) {
    if (source[key] !== undefined && !serverFields.has(key)) data[key] = source[key];
  }
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const currency = str(data.currency).toLowerCase();
  const language = str(data.language).toLowerCase();
  data.currency = currency === 'usd' ? 'usd' : 'idr';
  data.language = language === 'en' ? 'en' : 'id';
  data.status = normalizeStatus(data.status);
  data.invoiceNumber = str(data.invoiceNumber).trim() || `LAMA-${inv.id.slice(0, 8)}`;
  data.date = str(data.date);
  data.dueDate = str(data.dueDate);
  data.createdAt = str(data.createdAt) || now;
  data.items = Array.isArray(data.items) ? data.items : [];
  for (const key of ['customer', 'business'] as const) {
    const v = data[key];
    data[key] = v && typeof v === 'object' && !Array.isArray(v) ? v : { name: '', email: '', address: '' };
  }
  return data;
};

/**
 * Copies legacy invoices into the workspace, keeping their ids. Invoices that are
 * already there are left untouched, so running it again never overwrites edits.
 * Returns how many invoices were copied.
 */
export const migrateLegacyInvoices = async (
  db: Firestore,
  uid: string,
  orgId: string,
  legacy: LegacyInvoice[],
  now: string
): Promise<number> => {
  if (legacy.length === 0) return 0;

  const present = new Set((await getDocs(collection(db, paths.invoices(orgId)))).docs.map(d => d.id));
  const missing = legacy.filter(inv => !present.has(inv.id));

  for (let i = 0; i < missing.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const inv of missing.slice(i, i + BATCH_LIMIT)) {
      batch.set(doc(db, paths.invoice(orgId, inv.id)), {
        ...sanitizeLegacyInvoice(inv, now),
        createdBy: uid,
        updatedAt: now,
        migratedFromLegacyAt: now,
      });
    }
    await batch.commit();
  }
  return missing.length;
};

/**
 * Everything a signed-in user needs before using the app: an active workspace,
 * and their legacy invoices copied into it (once).
 */
export const bootstrapWorkspace = async (
  db: Firestore,
  user: WorkspaceUser,
  clock: () => string = () => new Date().toISOString()
): Promise<{ orgId: string; created: boolean; migrated: number }> => {
  let legacy: LegacyInvoice[] | null = null;
  const getLegacy = async () => (legacy ??= await loadLegacyInvoices(db, user.uid));

  const { orgId, created } = await ensureWorkspace(db, user, async () =>
    buildOrganizationSeed(user, await getLegacy(), clock())
  );

  const userRef = doc(db, paths.user(user.uid));
  const profile = (await getDoc(userRef)).data() as UserProfile | undefined;
  let migrated = 0;
  if (!profile?.legacyMigratedAt) {
    const now = clock();
    migrated = await migrateLegacyInvoices(db, user.uid, orgId, await getLegacy(), now);
    await setDoc(userRef, { legacyMigratedAt: now }, { merge: true });
  }

  return { orgId, created, migrated };
};
