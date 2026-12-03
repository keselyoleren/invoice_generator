import { doc, Firestore, updateDoc } from 'firebase/firestore';
import { paths } from './workspace';
import { normalizeProfile } from '../utils/organization';
import type { OrganizationProfile } from '../types/organization';

/** Saves the editable workspace profile (owner/admin only, enforced by rules). */
export const saveOrganizationProfile = async (
  db: Firestore,
  orgId: string,
  profile: OrganizationProfile,
  options: { completeOnboarding?: boolean } = {}
) => {
  const now = new Date().toISOString();
  await updateDoc(doc(db, paths.organization(orgId)), {
    ...normalizeProfile(profile),
    updatedAt: now,
    ...(options.completeOnboarding ? { onboardingCompletedAt: now } : {}),
  });
};

/** Marks onboarding as done without changing the profile ("skip"). */
export const skipOnboarding = async (db: Firestore, orgId: string) => {
  const now = new Date().toISOString();
  await updateDoc(doc(db, paths.organization(orgId)), { onboardingCompletedAt: now, updatedAt: now });
};
