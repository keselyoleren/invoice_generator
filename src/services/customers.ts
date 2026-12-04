import { addDoc, collection, deleteDoc, doc, Firestore, updateDoc, writeBatch } from 'firebase/firestore';
import { paths } from './workspace';
import type { CustomerInput, CustomerRecord } from '../types/customer';
import { cleanCustomer, nameKey } from '../utils/customers';

/** Fields a customer document may have. Keep in sync with customerKeys() in firestore.rules. */
export const CUSTOMER_FIELDS = [
  'name', 'nameKey', 'email', 'phone', 'address', 'taxId', 'notes', 'createdAt', 'updatedAt', 'createdBy', 'importedAt',
] as const;

const BATCH_LIMIT = 400;

const toDoc = (input: CustomerInput) => {
  const c = cleanCustomer(input);
  return { ...c, nameKey: nameKey(c.name) };
};

export const createCustomer = async (db: Firestore, orgId: string, uid: string, input: CustomerInput): Promise<CustomerRecord> => {
  const now = new Date().toISOString();
  const data = { ...toDoc(input), createdAt: now, updatedAt: now, createdBy: uid };
  const ref = await addDoc(collection(db, paths.customers(orgId)), data);
  return { id: ref.id, ...data } as CustomerRecord;
};

export const updateCustomer = async (db: Firestore, orgId: string, id: string, input: CustomerInput) => {
  const data: Record<string, string> = { ...toDoc(input), updatedAt: new Date().toISOString() };
  // Cleared optional fields are written empty, so the old value goes away.
  data.taxId = data.taxId ?? '';
  data.notes = data.notes ?? '';
  await updateDoc(doc(db, paths.customer(orgId, id)), data);
};

export const deleteCustomer = (db: Firestore, orgId: string, id: string) => deleteDoc(doc(db, paths.customer(orgId, id)));

/** Adds the given customers (from `customersToImport`) in batches. Returns how many. */
export const importCustomers = async (db: Firestore, orgId: string, uid: string, inputs: CustomerInput[]) => {
  const now = new Date().toISOString();
  for (let i = 0; i < inputs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const input of inputs.slice(i, i + BATCH_LIMIT)) {
      batch.set(doc(collection(db, paths.customers(orgId))), {
        ...toDoc(input),
        createdAt: now,
        updatedAt: now,
        createdBy: uid,
        importedAt: now,
      });
    }
    await batch.commit();
  }
  return inputs.length;
};
