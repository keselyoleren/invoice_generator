import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  deleteField,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { createTestEnv, PROJECT_ID } from './setup';

let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
let counter = 0;

const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

/** A signed-in client app (real SDK, real security rules) for a fresh user. */
const signIn = async (displayName: string | null = 'Rina') => {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `user-${++counter}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  const email = `user${counter}-${Date.now()}@test.local`;
  const cred = await createUserWithEmailAndPassword(auth, email, 'test-pass-123');
  return { db, user: { uid: cred.user.uid, email, displayName } };
};

const legacyInvoice = (uid: string, i: number) => ({
  userId: uid,
  invoiceNumber: `INV-${i}`,
  date: '2026-01-01',
  dueDate: '2026-01-15',
  customer: { name: `Pelanggan ${i}`, email: '', address: '' },
  business: { name: i === 2 ? 'Klei Mate' : 'Nama Lama', email: 'k@example.com', address: 'Jogja', phone: '0812' },
  items: [{ id: 'a', description: 'x', quantity: 1, price: 1000 }],
  status: 'Lunas',
  subtotal: 1000,
  taxTotal: 0,
  total: 1000,
  currency: 'idr',
  language: 'id',
  notes: 'Transfer BCA',
  createdAt: `2026-01-0${i + 1}T00:00:00.000Z`,
});

const seedLegacy = (uid: string, count: number) =>
  env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    for (let start = 0; start < count; start += 400) {
      const batch = f.batch();
      for (let i = start; i < Math.min(count, start + 400); i++) {
        batch.set(f.doc(`invoices/legacy-${uid}-${i}`), legacyInvoice(uid, Math.min(i, 8)));
      }
      await batch.commit();
    }
  });

/** Workspaces owned by uid, counted with rules disabled (clients cannot list workspaces). */
const countOwnedOrgs = async (uid: string) => {
  let count = 0;
  await env.withSecurityRulesDisabled(async ctx => {
    count = (await ctx.firestore().collection('organizations').where('ownerId', '==', uid).get()).size;
  });
  return count;
};

beforeAll(async () => {
  env = await createTestEnv();
});

beforeEach(async () => {
  await env.clearFirestore();
});

afterAll(async () => {
  await Promise.all(apps.map(a => deleteApp(a)));
  await env.cleanup();
});

describe('bootstrapWorkspace', () => {
  it('creates a workspace for a new user, with them as owner', async () => {
    const { db, user } = await signIn('Rina');
    const result = await bootstrapWorkspace(db, user);

    expect(result).toMatchObject({ created: true, migrated: 0 });
    expect(await countOwnedOrgs(user.uid)).toBe(1);
    const org = (await getDoc(doc(db, `organizations/${result.orgId}`))).data();
    expect(org).toMatchObject({ name: 'Rina', ownerId: user.uid, plan: 'free' });
    const member = (await getDoc(doc(db, `organizations/${result.orgId}/members/${user.uid}`))).data();
    expect(member).toMatchObject({ role: 'owner' });
    const profile = (await getDoc(doc(db, `users/${user.uid}`))).data();
    expect(profile).toMatchObject({ activeOrgId: result.orgId });
    expect(profile?.legacyMigratedAt).toBeTruthy();
  });

  it('migrates legacy invoices with the same ids and seeds the profile from the latest one', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, 3);

    const result = await bootstrapWorkspace(db, user);
    expect(result).toMatchObject({ created: true, migrated: 3 });

    const org = (await getDoc(doc(db, `organizations/${result.orgId}`))).data();
    expect(org).toMatchObject({ name: 'Klei Mate', phone: '0812', defaults: { notes: 'Transfer BCA', dueDays: 14 } });

    const invoices = await getDocs(collection(db, `organizations/${result.orgId}/invoices`));
    expect(invoices.docs.map(d => d.id).sort()).toEqual([0, 1, 2].map(i => `legacy-${user.uid}-${i}`));
    for (const d of invoices.docs) {
      expect(d.data().createdBy).toBe(user.uid);
      expect(d.data().userId).toBeUndefined();
      // Totals are not copied: the Cloud Function computes them from the items.
      expect(d.data().total).toBeUndefined();
    }

    // Legacy data is kept as a backup.
    const legacy = await getDocs(query(collection(db, 'invoices'), where('userId', '==', user.uid)));
    expect(legacy.size).toBe(3);
  });

  it('is idempotent and never overwrites edits made after migration', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, 2);
    const first = await bootstrapWorkspace(db, user);

    const edited = doc(db, `organizations/${first.orgId}/invoices/legacy-${user.uid}-0`);
    await updateDoc(edited, { notes: 'diedit' });

    const second = await bootstrapWorkspace(db, user);
    expect(second).toEqual({ orgId: first.orgId, created: false, migrated: 0 });
    expect(await countOwnedOrgs(user.uid)).toBe(1);

    // Even if the "migrated" flag were lost, a re-run only fills gaps.
    await updateDoc(doc(db, `users/${user.uid}`), { legacyMigratedAt: deleteField() });
    const third = await bootstrapWorkspace(db, user);
    expect(third).toMatchObject({ orgId: first.orgId, migrated: 0 });
    expect((await getDoc(edited)).data()?.notes).toBe('diedit');
  });

  it('creates exactly one workspace when two tabs sign in at once', async () => {
    const { db, user } = await signIn();
    const [a, b] = await Promise.all([bootstrapWorkspace(db, user), bootstrapWorkspace(db, user)]);
    expect(a.orgId).toBe(b.orgId);
    expect(await countOwnedOrgs(user.uid)).toBe(1);
  });

  it('migrates more invoices than fit in one batch', async () => {
    const { db, user } = await signIn();
    await seedLegacy(user.uid, 450);
    const result = await bootstrapWorkspace(db, user);
    expect(result.migrated).toBe(450);
    const invoices = await getDocs(collection(db, `organizations/${result.orgId}/invoices`));
    expect(invoices.size).toBe(450);
  }, 60_000);

  it('normalizes invoices from the first app version while migrating', async () => {
    const { db, user } = await signIn();
    await env.withSecurityRulesDisabled(async ctx => {
      await ctx.firestore().doc(`invoices/old-${user.uid}`).set({
        userId: user.uid,
        invoiceNumber: 'INV-001',
        date: '2025-01-01',
        dueDate: '2025-01-15',
        customer: { name: 'C', email: '', address: '' },
        business: { name: 'Lama', email: '', address: '' },
        items: [],
        status: 'paid',
        currency: 'IDR',
        language: 'id',
        subtotal: 0,
        taxTotal: 0,
        total: 0,
        createdAt: '2025-01-01T00:00:00Z',
        template: 'modern',
      });
    });
    const { orgId, migrated } = await bootstrapWorkspace(db, user);
    expect(migrated).toBe(1);
    const inv = (await getDoc(doc(db, `organizations/${orgId}/invoices/old-${user.uid}`))).data();
    expect(inv).toMatchObject({ status: 'Lunas', currency: 'idr', invoiceNumber: 'INV-001', createdBy: user.uid });
    expect(inv).not.toHaveProperty('template');
    expect(inv).not.toHaveProperty('userId');
    const org = (await getDoc(doc(db, `organizations/${orgId}`))).data();
    expect(org?.defaults.currency).toBe('idr');
  });

  it("keeps users' workspaces apart", async () => {
    const a = await signIn('A');
    const b = await signIn('B');
    await seedLegacy(a.user.uid, 1);
    const orgA = await bootstrapWorkspace(a.db, a.user);
    const orgB = await bootstrapWorkspace(b.db, b.user);
    expect(orgA.orgId).not.toBe(orgB.orgId);
    expect(orgB.migrated).toBe(0);
    await expect(getDocs(collection(b.db, `organizations/${orgA.orgId}/invoices`))).rejects.toThrow();
  });
});
