import { collection, doc, Firestore, getDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { paths } from './workspace';
import { isAssetRef, prepareLogoAsset } from './assets';
import type { Organization } from '../types/organization';

const BATCH_LIMIT = 400;

export interface LogoMigrationResult {
  assets: number;
  invoices: number;
  failed: number;
  skipped: boolean;
}

/**
 * One-time move of logos stored inline (data URLs) or as paths (e.g. /img/...) into
 * assets. Each distinct logo becomes one asset; the workspace and every invoice
 * using it then point to the asset instead of carrying a copy.
 *
 * `toDataUrl` turns a stored logo value into a (small) data URL; it is injected so
 * the browser can resize with a canvas while tests can stub it.
 * Must run as an owner/admin. Logos that cannot be converted are left untouched and
 * the migration is retried next time.
 */
export const migrateLogos = async (
  db: Firestore,
  orgId: string,
  uid: string,
  toDataUrl: (value: string) => Promise<string>,
  now: string = new Date().toISOString()
): Promise<LogoMigrationResult> => {
  const orgRef = doc(db, paths.organization(orgId));
  const org = (await getDoc(orgRef)).data() as Organization | undefined;
  if (!org || org.logoMigratedAt) return { assets: 0, invoices: 0, failed: 0, skipped: true };

  const invoices = (await getDocs(collection(db, paths.invoices(orgId)))).docs;
  const logoOf = (data: Record<string, unknown>) => (data.business as { logo?: string } | undefined)?.logo;

  const values = new Set<string>();
  if (org.logo && !isAssetRef(org.logo)) values.add(org.logo);
  for (const d of invoices) {
    const logo = logoOf(d.data());
    if (logo && !isAssetRef(logo)) values.add(logo);
  }

  const refs = new Map<string, string>();
  let failed = 0;
  for (const value of values) {
    try {
      const asset = prepareLogoAsset(db, orgId, await toDataUrl(value), uid);
      await setDoc(asset.docRef, asset.data);
      refs.set(value, asset.ref);
    } catch (error) {
      failed++;
      console.warn('Could not migrate logo', value.slice(0, 60), error);
    }
  }

  const toUpdate = invoices.filter(d => refs.has(logoOf(d.data()) ?? ''));
  for (let i = 0; i < toUpdate.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const d of toUpdate.slice(i, i + BATCH_LIMIT)) {
      batch.update(d.ref, { 'business.logo': refs.get(logoOf(d.data()) as string) });
    }
    await batch.commit();
  }

  await updateDoc(orgRef, {
    ...(org.logo && refs.has(org.logo) ? { logo: refs.get(org.logo) } : {}),
    ...(failed === 0 ? { logoMigratedAt: now } : {}),
  });

  return { assets: refs.size, invoices: toUpdate.length, failed, skipped: false };
};
