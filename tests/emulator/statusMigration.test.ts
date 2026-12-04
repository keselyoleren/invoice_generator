import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, initializeFirestore } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { migrateInvoiceStatuses } from '../../src/services/statusMigration';
import { createTestEnv, PROJECT_ID } from './setup';

let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
let n = 0;
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

/** A signed-in client (real SDK, real rules) owning a fresh workspace. */
const signIn = async () => {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `status-${++n}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  const email = `status${n}-${Date.now()}@test.local`;
  const cred = await createUserWithEmailAndPassword(auth, email, 'test-pass-123');
  const user = { uid: cred.user.uid, email, displayName: 'Rina' };
  const { orgId } = await bootstrapWorkspace(db, user);
  return { db, orgId };
};

/** Invoices as an earlier app version stored them. */
const seed = (orgId: string, statuses: string[]) =>
  env.withSecurityRulesDisabled(async ctx => {
    for (const [i, status] of statuses.entries()) {
      await ctx.firestore().doc(`organizations/${orgId}/invoices/i${i}`).set({
        invoiceNumber: `INV-${i}`,
        date: '2026-01-01',
        dueDate: '2026-01-15',
        customer: { name: 'C', email: '', address: '' },
        business: { name: 'B', email: '', address: '' },
        items: [],
        status,
        currency: 'idr',
        language: 'id',
        createdAt: 't',
        createdBy: 'x',
      });
    }
  });

const statuses = async (db: ReturnType<typeof initializeFirestore>, orgId: string) =>
  Object.fromEntries((await getDocs(collection(db, `organizations/${orgId}/invoices`))).docs.map(d => [d.id, d.data().status]));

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

describe('migrateInvoiceStatuses', () => {
  it('rewrites status names of earlier versions to codes and marks the workspace', async () => {
    const { db, orgId } = await signIn();
    await seed(orgId, ['Dp', 'Belum Terbayar', 'Lunas', 'paid', 'draft']);

    expect(await migrateInvoiceStatuses(db, orgId, 'T')).toBe(3);
    expect(await statuses(db, orgId)).toEqual({ i0: 'partially_paid', i1: 'sent', i2: 'paid', i3: 'paid', i4: 'draft' });
    expect((await getDoc(doc(db, `organizations/${orgId}`))).data()?.statusMigratedAt).toBe('T');
  });

  it('runs only once', async () => {
    const { db, orgId } = await signIn();
    await migrateInvoiceStatuses(db, orgId);
    await seed(orgId, ['Lunas']);
    expect(await migrateInvoiceStatuses(db, orgId)).toBeNull();
    expect(await statuses(db, orgId)).toEqual({ i0: 'Lunas' });
  });
});
