import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, initializeFirestore } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { migrateInvoiceStatuses } from '../../src/services/statusMigration';
import { migrateDownPayments } from '../../src/services/payments';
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
  return { db, orgId, uid: user.uid };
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

describe('migrateDownPayments (F5-05)', () => {
  it('turns down payments stored on invoices into payment records, once', async () => {
    const { db, orgId, uid } = await signIn();
    await env.withSecurityRulesDisabled(async ctx => {
      const base = {
        invoiceNumber: 'INV-D', date: '2026-02-03', dueDate: '2026-02-17', notes: '', terms: '',
        customer: { name: 'C', email: '', address: '' }, business: { name: 'B', email: '', address: '' },
        items: [{ id: 'a', description: 'X', quantity: 1, price: 1000 }], currency: 'idr', language: 'id', createdAt: 't', createdBy: 'x',
      };
      const f = ctx.firestore();
      await f.doc(`organizations/${orgId}/invoices/dp`).set({
        ...base, status: 'partially_paid', downPaymentMode: 'percentage', downPaymentPercentage: 40, downPaymentAmount: 400,
      });
      await f.doc(`organizations/${orgId}/invoices/full`).set({ ...base, status: 'sent' });
      // A stale DP on an invoice that is no longer partially paid is not a payment.
      await f.doc(`organizations/${orgId}/invoices/paid`).set({ ...base, status: 'paid', downPaymentAmount: 400 });
    });

    expect(await migrateDownPayments(db, orgId, uid, '2026-12-04T00:00:00.000Z')).toBe(1);
    const dp = (await getDoc(doc(db, `organizations/${orgId}/invoices/dp`))).data();
    expect(dp).toMatchObject({ status: 'partially_paid', downPaymentAmount: 0, downPaymentPercentage: 0 });
    const payments = (await getDocs(collection(db, `organizations/${orgId}/invoices/dp/payments`))).docs.map(d => d.data());
    expect(payments).toEqual([
      { amount: 400, date: '2026-02-03', method: 'other', source: 'down_payment', createdAt: '2026-12-04T00:00:00.000Z', createdBy: uid },
    ]);
    expect((await getDocs(collection(db, `organizations/${orgId}/invoices/full/payments`))).size).toBe(0);
    expect((await getDoc(doc(db, `organizations/${orgId}`))).data()?.paymentsMigratedAt).toBe('2026-12-04T00:00:00.000Z');
    expect(await migrateDownPayments(db, orgId, uid)).toBeNull();
  });
});
