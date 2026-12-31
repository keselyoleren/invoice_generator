import { collection, Firestore, getDocs } from 'firebase/firestore';
import { paths } from './workspace';
import type { InvoicePayment } from '../types/invoice';

/** Payment lists fetched at the same time; keeps a large workspace from flooding the connection. */
const CONCURRENCY = 8;

/** The payments of every given invoice, by invoice id (F5-05 keeps them per invoice). */
export const loadPayments = async (db: Firestore, orgId: string, invoiceIds: string[]): Promise<Record<string, InvoicePayment[]>> => {
  const out: Record<string, InvoicePayment[]> = {};
  const queue = [...invoiceIds];
  const worker = async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      const snap = await getDocs(collection(db, paths.payments(orgId, id)));
      out[id] = snap.docs.map(d => ({ id: d.id, ...d.data() }) as InvoicePayment);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  return out;
};
