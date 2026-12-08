import { addDoc, collection, deleteDoc, doc, Firestore, updateDoc } from 'firebase/firestore';
import { paths } from './workspace';
import type { ProductInput, ProductRecord } from '../types/product';
import { nameKey } from '../utils/customers';
import { cleanProduct } from '../utils/products';

/** Fields a product document may have. Keep in sync with productKeys() in firestore.rules. */
export const PRODUCT_FIELDS = ['name', 'nameKey', 'price', 'currency', 'tax', 'notes', 'createdAt', 'updatedAt', 'createdBy'] as const;

const toDoc = (input: ProductInput) => {
  const p = cleanProduct(input);
  return { ...p, nameKey: nameKey(p.name) };
};

export const createProduct = async (db: Firestore, orgId: string, uid: string, input: ProductInput): Promise<ProductRecord> => {
  const now = new Date().toISOString();
  const data = { ...toDoc(input), createdAt: now, updatedAt: now, createdBy: uid };
  const ref = await addDoc(collection(db, paths.products(orgId)), data);
  return { id: ref.id, ...data };
};

export const updateProduct = async (db: Firestore, orgId: string, id: string, input: ProductInput) => {
  // A cleared note is written empty, so the old one goes away.
  await updateDoc(doc(db, paths.product(orgId, id)), { notes: '', ...toDoc(input), updatedAt: new Date().toISOString() });
};

export const deleteProduct = (db: Firestore, orgId: string, id: string) => deleteDoc(doc(db, paths.product(orgId, id)));
