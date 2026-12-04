import { collection, doc, Firestore, getDoc, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
import { paths } from './workspace';
import { normalizeStatus } from '../../shared/invoiceStatus';
import type { Organization } from '../types/organization';

const BATCH_LIMIT = 400;

/**
 * One-time rewrite of status names of earlier versions (Dp, Belum Terbayar,
 * Lunas) to the current codes (partially_paid, sent, paid) for every invoice of
 * the workspace (F2-08). Invoices edited later are also corrected by the Cloud
 * Function, but untouched ones only change here.
 *
 * Must run as an owner/admin (the workspace flag is theirs to set). Returns how
 * many invoices changed, or null when the workspace was already done.
 */
export const migrateInvoiceStatuses = async (
  db: Firestore,
  orgId: string,
  now: string = new Date().toISOString()
): Promise<number | null> => {
  const orgRef = doc(db, paths.organization(orgId));
  const org = (await getDoc(orgRef)).data() as Organization | undefined;
  if (!org || org.statusMigratedAt) return null;

  const invoices = (await getDocs(collection(db, paths.invoices(orgId)))).docs;
  const toUpdate = invoices.filter(d => d.data().status !== normalizeStatus(d.data().status));

  for (let i = 0; i < toUpdate.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const d of toUpdate.slice(i, i + BATCH_LIMIT)) {
      batch.update(d.ref, { status: normalizeStatus(d.data().status) });
    }
    await batch.commit();
  }

  await updateDoc(orgRef, { statusMigratedAt: now });
  return toUpdate.length;
};
