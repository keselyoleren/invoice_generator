import { collection, deleteDoc, doc, Firestore, getDoc, runTransaction, setDoc } from 'firebase/firestore';
import { paths } from './workspace';
import { allocateInvoiceNumber } from './invoiceNumber';
import { invoiceNumberKey } from '../utils/invoiceNumber';
import { cleanCustomer, nameKey } from '../utils/customers';
import { newInvoiceDefaults } from '../utils/organization';
import { whatsappNumber } from '../utils/phone';
import type { CustomerRecord } from '../types/customer';
import type { OrderImport, OrderSheetInput, SheetOrder } from '../types/order';
import type { Organization } from '../types/organization';

export const saveOrderSheet = (db: Firestore, orgId: string, uid: string, input: OrderSheetInput) =>
  setDoc(doc(db, paths.orderSheet(orgId)), { ...input, connectedAt: new Date().toISOString(), connectedBy: uid });

export const removeOrderSheet = (db: Firestore, orgId: string) => deleteDoc(doc(db, paths.orderSheet(orgId)));

/** Forgets that an order was handled, so the next check offers it again. */
export const forgetOrderImport = (db: Firestore, orgId: string, id: string) => deleteDoc(doc(db, paths.orderImport(orgId, id)));

/** The same name is the same customer unless both have a phone number and those differ. */
export const customerOfOrder = (customers: CustomerRecord[], order: SheetOrder): CustomerRecord | undefined => {
  const phone = whatsappNumber(order.customer.phone);
  const sameName = customers.filter(c => c.nameKey === nameKey(order.customer.name));
  return (
    sameName.find(c => phone && whatsappNumber(c.phone) === phone) ?? sameName.find(c => !phone || !whatsappNumber(c.phone))
  );
};

/**
 * Id of the record of an order: its group and how often that group was handled
 * before. Two people importing the same order at once get the same id, and the
 * second one finds it taken.
 */
export const orderImportId = (order: Pick<SheetOrder, 'groupId'>, imports: Pick<OrderImport, 'id'>[]): string => {
  const taken = new Set(imports.map(i => i.id));
  let n = 1;
  while (taken.has(`${order.groupId}-${n}`)) n++;
  return `${order.groupId}-${n}`;
};

const importRecord = (order: SheetOrder, uid: string, now: string) => ({
  groupId: order.groupId,
  customerName: order.customer.name,
  items: order.items.map(({ description, quantity }) => ({ description, quantity })),
  createdAt: now,
  createdBy: uid,
});

/** Notes that an order needs no invoice, so it is not offered again. */
export const skipOrder = async (db: Firestore, orgId: string, uid: string, order: SheetOrder, id: string): Promise<boolean> =>
  runTransaction(db, async tx => {
    const ref = doc(db, paths.orderImport(orgId, id));
    if ((await tx.get(ref)).exists()) return false;
    tx.set(ref, importRecord(order, uid, new Date().toISOString()));
    return true;
  });

interface ImportContext {
  organization: Organization;
  customers: CustomerRecord[];
}

/**
 * Makes a draft invoice of an order, with a new customer when needed, and
 * records the order as handled, all or nothing. Returns null when someone else
 * just did. A draft, because the sheet does not have everything (shipping).
 */
export const importOrder = async (
  db: Firestore,
  orgId: string,
  uid: string,
  order: SheetOrder,
  id: string,
  { organization, customers }: ImportContext
): Promise<{ invoiceId: string; invoiceNumber: string; newCustomer?: CustomerRecord } | null> => {
  const importRef = doc(db, paths.orderImport(orgId, id));
  // Before taking a number, so an order already handled leaves no gap in the sequence.
  if ((await getDoc(importRef)).exists()) return null;
  const invoiceNumber = await allocateInvoiceNumber(db, orgId, organization.numbering, order.date);
  const known = customerOfOrder(customers, order);
  const customerRef = known ? null : doc(collection(db, paths.customers(orgId)));
  const invoiceRef = doc(collection(db, paths.invoices(orgId)));
  const defaults = newInvoiceDefaults(organization, order.date);
  const now = new Date().toISOString();
  const customer = { ...cleanCustomer(order.customer), nameKey: nameKey(order.customer.name), createdAt: now, updatedAt: now, createdBy: uid };

  const created = await runTransaction(db, async tx => {
    if ((await tx.get(importRef)).exists()) return false;
    if (customerRef) tx.set(customerRef, customer);
    tx.set(invoiceRef, {
      invoiceNumber,
      invoiceNumberKey: invoiceNumberKey(invoiceNumber),
      date: defaults.date,
      dueDate: defaults.dueDate,
      customer: order.customer,
      customerId: known?.id ?? customerRef!.id,
      business: defaults.business,
      items: order.items.map((item, i) => ({ id: `item-${i + 1}`, ...item })),
      notes: defaults.notes,
      terms: defaults.terms,
      status: 'draft',
      downPaymentMode: 'percentage',
      downPaymentPercentage: 0,
      downPaymentAmount: 0,
      invoiceType: 'full',
      parentInvoiceId: '',
      parentInvoiceNumber: '',
      currency: 'idr',
      language: 'id',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
    tx.set(importRef, { ...importRecord(order, uid, now), invoiceId: invoiceRef.id, invoiceNumber });
    return true;
  });
  if (!created) return null;
  return {
    invoiceId: invoiceRef.id,
    invoiceNumber,
    ...(customerRef ? { newCustomer: { id: customerRef.id, ...customer } as CustomerRecord } : {}),
  };
};
