import type { Customer, Invoice } from '../types/invoice';
import type { CustomerInput, CustomerRecord } from '../types/customer';
import { owedAmounts } from './outstanding';
import { normalizeStatus } from '../../shared/invoiceStatus';

/** Name as compared for duplicates and search: trimmed, single spaces, lower case. */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

const emailKey = (email?: string) => (email ?? '').trim().toLowerCase();

/** Cleaned-up form input: trimmed, empty optional fields left out. */
export const cleanCustomer = (input: CustomerInput): CustomerInput => {
  const out: CustomerInput = {
    name: input.name.trim().replace(/\s+/g, ' '),
    email: input.email.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
  };
  if (input.taxId?.trim()) out.taxId = input.taxId.trim();
  if (input.notes?.trim()) out.notes = input.notes.trim();
  return out;
};

/** The snapshot an invoice keeps of a customer. */
export const invoiceCustomerFrom = (c: Pick<CustomerRecord, 'name' | 'email' | 'phone' | 'address' | 'taxId'>): Customer => {
  const out: Customer = { name: c.name, email: c.email || '', address: c.address || '', phone: c.phone || '' };
  if (c.taxId) out.taxId = c.taxId;
  return out;
};

/** An existing customer that is the same as `c`: same email, or same name. */
export const findDuplicate = (
  customers: CustomerRecord[],
  c: { name: string; email?: string },
  ignoreId?: string
): CustomerRecord | undefined => {
  const key = nameKey(c.name);
  const email = emailKey(c.email);
  return customers.find(x => x.id !== ignoreId && ((email && emailKey(x.email) === email) || x.nameKey === key));
};

/**
 * Customers found on invoices that are not in the list yet, one per person:
 * the same email or the same name is the same customer. The newest invoice
 * gives the contact details.
 */
export const customersToImport = (invoices: Invoice[], existing: CustomerRecord[]): CustomerInput[] => {
  const found: (CustomerInput & { key: string; email: string })[] = [];
  const newestFirst = [...invoices].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  for (const inv of newestFirst) {
    const c = inv.customer;
    const name = c?.name?.trim();
    if (!name) continue;
    if (findDuplicate(existing, { name, email: c.email })) continue;
    const key = nameKey(name);
    const email = emailKey(c.email);
    if (found.some(f => f.key === key || (email && emailKey(f.email) === email))) continue;
    found.push({ key, ...cleanCustomer({ name, email: c.email ?? '', phone: c.phone ?? '', address: c.address ?? '', taxId: c.taxId }) });
  }
  return found.map(f => {
    const c: CustomerInput & { key?: string } = { ...f };
    delete c.key;
    return c;
  });
};

/**
 * Invoices of a customer: those linked to it, and older ones (no link) billed
 * to the same name or email. Newest first.
 */
export const invoicesOfCustomer = (customer: CustomerRecord, invoices: Invoice[]): Invoice[] => {
  const email = emailKey(customer.email);
  return invoices
    .filter(inv =>
      inv.customerId
        ? inv.customerId === customer.id
        : nameKey(inv.customer?.name ?? '') === customer.nameKey || (!!email && emailKey(inv.customer?.email) === email)
    )
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
};

export interface CustomerStats {
  invoiceCount: number;
  /** Per currency: billed (non-draft, non-void) and still owed. */
  billed: Partial<Record<Invoice['currency'], number>>;
  outstanding: Partial<Record<Invoice['currency'], number>>;
  lastInvoiceDate?: string;
}

/**
 * Totals of a customer's invoices. `allInvoices` is the whole workspace, so a
 * settlement invoice finds its DP invoice for the amount owed.
 */
export const customerStats = (mine: Invoice[], allInvoices: Invoice[]): CustomerStats => {
  const owed = owedAmounts(allInvoices);
  const mineIds = new Set(mine.map(i => i.id));
  const stats: CustomerStats = { invoiceCount: mine.length, billed: {}, outstanding: {} };
  for (const inv of mine) {
    const currency = inv.currency === 'usd' ? 'usd' : 'idr';
    const status = normalizeStatus(inv.status);
    const isRepeat = inv.invoiceType === 'pelunasan' && !!inv.parentInvoiceId && mineIds.has(inv.parentInvoiceId);
    if (status !== 'draft' && status !== 'void' && !isRepeat) stats.billed[currency] = (stats.billed[currency] ?? 0) + (inv.total || 0);
    const due = owed.get(inv.id);
    if (due) stats.outstanding[currency] = (stats.outstanding[currency] ?? 0) + due;
    if (inv.date && (!stats.lastInvoiceDate || inv.date > stats.lastInvoiceDate)) stats.lastInvoiceDate = inv.date;
  }
  return stats;
};
