import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, initializeFirestore } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { migrateLogos } from '../../src/services/logoMigration';
import { clearAssetCache, resolveImageSrc } from '../../src/services/assets';
import { saveOrganizationProfile } from '../../src/services/organization';
import { profileFromOrganization } from '../../src/utils/organization';
import type { Organization } from '../../src/types/organization';
import { createTestEnv, PROJECT_ID } from './setup';

let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
let n = 0;
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

const signIn = async () => {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `logo-${++n}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  const email = `logo${n}-${Date.now()}@test.local`;
  const cred = await createUserWithEmailAndPassword(auth, email, 'test-pass-123');
  return { db, user: { uid: cred.user.uid, email, displayName: 'Rina' } };
};

const PATH_LOGO = '/img/logo_keli_mate.jpeg';
const INLINE_LOGO = 'data:image/png;base64,' + 'A'.repeat(2000);
const OTHER_LOGO = 'data:image/png;base64,' + 'B'.repeat(2000);

const seedLegacy = (uid: string, logos: string[]) =>
  env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    for (const [i, logo] of logos.entries()) {
      await f.doc(`invoices/l-${uid}-${i}`).set({
        userId: uid,
        invoiceNumber: `INV-${i}`,
        date: '2026-01-01',
        dueDate: '2026-01-15',
        createdAt: `2026-01-0${i + 1}T00:00:00Z`,
        business: { name: 'Klei Mate', email: '', address: '', logo },
        customer: { name: 'C', email: '', address: '' },
        items: [],
        status: 'Lunas',
        total: 0,
        currency: 'idr',
        language: 'id',
      });
    }
  });

// Stand-in for the browser converter: paths become a small data URL, data URLs pass through.
const fakeToDataUrl = async (value: string) => (value.startsWith('data:') ? value : 'data:image/jpeg;base64,' + 'C'.repeat(1000));

beforeAll(async () => {
  env = await createTestEnv();
});
beforeEach(async () => {
  await env.clearFirestore();
  clearAssetCache();
});
afterAll(async () => {
  await Promise.all(apps.map(a => deleteApp(a)));
  await env.cleanup();
});

describe('migrateLogos', () => {
  it('turns each distinct legacy logo into one asset and points workspace and invoices to it', async () => {
    const { db, user } = await signIn();
    // Latest invoice (index 2) uses the path logo, so the workspace is seeded with it.
    await seedLegacy(user.uid, [INLINE_LOGO, INLINE_LOGO, PATH_LOGO]);
    const { orgId } = await bootstrapWorkspace(db, user);

    const result = await migrateLogos(db, orgId, user.uid, fakeToDataUrl, 'T');
    expect(result).toEqual({ assets: 2, invoices: 3, failed: 0, skipped: false });

    const org = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;
    expect(org.logo).toMatch(new RegExp(`^asset:${orgId}/`));
    expect(org.logoMigratedAt).toBe('T');

    const invoices = (await getDocs(collection(db, `organizations/${orgId}/invoices`))).docs.map(d => d.data());
    const refs = invoices.map(i => i.business.logo);
    expect(refs.every(r => r.startsWith('asset:'))).toBe(true);
    expect(new Set(refs).size).toBe(2);
    expect(invoices.find(i => i.invoiceNumber === 'INV-2')?.business.logo).toBe(org.logo);

    expect(await resolveImageSrc(db, invoices.find(i => i.invoiceNumber === 'INV-0')?.business.logo)).toBe(INLINE_LOGO);
  });

  it('runs only once', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, [INLINE_LOGO]);
    const { orgId } = await bootstrapWorkspace(db, user);
    await migrateLogos(db, orgId, user.uid, fakeToDataUrl);
    expect(await migrateLogos(db, orgId, user.uid, fakeToDataUrl)).toMatchObject({ skipped: true });
    const assets = await getDocs(collection(db, `organizations/${orgId}/assets`));
    expect(assets.size).toBe(1);
  });

  it('leaves logos it cannot convert and retries next time', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, [INLINE_LOGO, PATH_LOGO]);
    const { orgId } = await bootstrapWorkspace(db, user);

    const failingPaths = async (v: string) => {
      if (!v.startsWith('data:')) throw new Error('404');
      return v;
    };
    const first = await migrateLogos(db, orgId, user.uid, failingPaths);
    expect(first).toMatchObject({ assets: 1, invoices: 1, failed: 1 });
    const org = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;
    expect(org.logo).toBe(PATH_LOGO);
    expect(org.logoMigratedAt).toBeUndefined();

    const second = await migrateLogos(db, orgId, user.uid, fakeToDataUrl);
    expect(second).toMatchObject({ assets: 1, invoices: 1, failed: 0 });
  });

  it('does nothing for a workspace without logos', async () => {
    const { db, user } = await signIn();
    const { orgId } = await bootstrapWorkspace(db, user);
    expect(await migrateLogos(db, orgId, user.uid, fakeToDataUrl)).toEqual({ assets: 0, invoices: 0, failed: 0, skipped: false });
  });
});

describe('saveOrganizationProfile with a new logo', () => {
  it('does not put back an old logo path that the migration already replaced', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, [PATH_LOGO]);
    const { orgId } = await bootstrapWorkspace(db, user);
    // A form opened before the migration still holds the old path.
    const before = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;
    await migrateLogos(db, orgId, user.uid, fakeToDataUrl);
    await saveOrganizationProfile(db, orgId, user.uid, { ...profileFromOrganization(before), name: 'Baru' });
    const after = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;
    expect(after.name).toBe('Baru');
    expect(after.logo).toMatch(/^asset:/);
  });

  it('removes the logo when cleared', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, [PATH_LOGO]);
    const { orgId } = await bootstrapWorkspace(db, user);
    const org = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;
    await saveOrganizationProfile(db, orgId, user.uid, { ...profileFromOrganization(org), logo: '' });
    expect(((await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization).logo).toBe('');
  });

  it('stores the upload as an asset and keeps only the reference', async () => {
    const { db, user } = await signIn();
    const { orgId } = await bootstrapWorkspace(db, user);
    const org = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;

    await saveOrganizationProfile(db, orgId, user.uid, { ...profileFromOrganization(org), logo: OTHER_LOGO });
    const saved = (await getDoc(doc(db, `organizations/${orgId}`))).data() as Organization;
    expect(saved.logo).toMatch(/^asset:/);
    expect(await resolveImageSrc(db, saved.logo)).toBe(OTHER_LOGO);

    // Saving again without changes does not create another asset.
    await saveOrganizationProfile(db, orgId, user.uid, profileFromOrganization(saved));
    expect((await getDocs(collection(db, `organizations/${orgId}/assets`))).size).toBe(1);
  });
});
