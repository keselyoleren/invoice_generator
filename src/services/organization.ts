import { doc, Firestore, updateDoc, writeBatch } from 'firebase/firestore';
import { paths } from './workspace';
import { AssetKind, isAssetRef, isDataUrl, prepareImageAsset } from './assets';
import { normalizeProfile } from '../utils/organization';
import type { OrganizationProfile } from '../types/organization';

/**
 * Saves the editable workspace profile (owner/admin only, enforced by rules).
 * A newly uploaded image (logo, QRIS, signature, stamp; data URL) is stored as an asset in the
 * same batch and the profile keeps only its reference.
 */
export const saveOrganizationProfile = async (
  db: Firestore,
  orgId: string,
  uid: string,
  profile: OrganizationProfile,
  options: { completeOnboarding?: boolean } = {}
) => {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  const normalized = normalizeProfile(profile);

  const { logo, qris, signature, stamp, ...rest } = normalized;
  const update: Partial<OrganizationProfile> = rest;
  const image = (kind: AssetKind, value: string) => {
    if (isDataUrl(value)) {
      const asset = prepareImageAsset(db, orgId, value, uid, kind);
      batch.set(asset.docRef, asset.data);
      update[kind] = asset.ref;
    } else if (value === '' || isAssetRef(value)) {
      update[kind] = value;
    }
    // Any other value is a logo from an older version (path or inline image) that the
    // background migration may be replacing right now: leave the stored one alone.
  };
  image('logo', logo);
  image('qris', qris);
  image('signature', signature);
  image('stamp', stamp);

  batch.update(doc(db, paths.organization(orgId)), {
    ...update,
    updatedAt: now,
    ...(options.completeOnboarding ? { onboardingCompletedAt: now } : {}),
  });
  await batch.commit();
};

/** Marks onboarding as done without changing the profile ("skip"). */
export const skipOnboarding = async (db: Firestore, orgId: string) => {
  const now = new Date().toISOString();
  await updateDoc(doc(db, paths.organization(orgId)), { onboardingCompletedAt: now, updatedAt: now });
};
