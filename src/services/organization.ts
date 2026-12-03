import { doc, Firestore, updateDoc, writeBatch } from 'firebase/firestore';
import { paths } from './workspace';
import { isDataUrl, prepareLogoAsset } from './assets';
import { normalizeProfile } from '../utils/organization';
import type { OrganizationProfile } from '../types/organization';

/**
 * Saves the editable workspace profile (owner/admin only, enforced by rules).
 * A newly uploaded logo (data URL) is stored as an asset in the same batch and
 * the profile keeps only its reference.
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

  if (isDataUrl(normalized.logo)) {
    const asset = prepareLogoAsset(db, orgId, normalized.logo, uid);
    batch.set(asset.docRef, asset.data);
    normalized.logo = asset.ref;
  }

  batch.update(doc(db, paths.organization(orgId)), {
    ...normalized,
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
