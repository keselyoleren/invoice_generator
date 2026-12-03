import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { addDoc, collection, connectFirestoreEmulator, Firestore, initializeFirestore } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { allocateInvoiceNumber, isInvoiceNumberTaken, peekNextInvoiceNumber } from '../../src/services/invoiceNumber';
import { createTestEnv, PROJECT_ID } from './setup';

let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
let n = 0;
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

const client = async (): Promise<{ db: Firestore; uid: string; email: string }> => {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `num-${++n}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  const email = `num${n}-${Date.now()}@test.local`;
  const cred = await createUserWithEmailAndPassword(auth, email, 'test-pass-123');
  return { db, uid: cred.user.uid, email };
};

const invoice = (createdBy: string, invoiceNumber: string, withKey = true) => ({
  invoiceNumber,
  ...(withKey ? { invoiceNumberKey: invoiceNumber.toLowerCase() } : {}),
  date: '2026-12-03',
  dueDate: '2026-12-17',
  customer: { name: 'C', email: '', address: '' },
  business: { name: 'B', email: '', address: '' },
  items: [],
  status: 'Belum Terbayar',
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  createdBy,
});

const MONTHLY = { format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' as const };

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

const workspace = async () => {
  const c = await client();
  const { orgId } = await bootstrapWorkspace(c.db, { uid: c.uid, email: c.email, displayName: 'Rina' });
  return { ...c, orgId };
};

describe('allocateInvoiceNumber', () => {
  it('counts up per month and restarts in a new month', async () => {
    const { db, orgId } = await workspace();
    expect(await peekNextInvoiceNumber(db, orgId, MONTHLY, '2026-12-03')).toBe('INV/2026/12/0001');
    expect(await allocateInvoiceNumber(db, orgId, MONTHLY, '2026-12-03')).toBe('INV/2026/12/0001');
    expect(await allocateInvoiceNumber(db, orgId, MONTHLY, '2026-12-20')).toBe('INV/2026/12/0002');
    expect(await allocateInvoiceNumber(db, orgId, MONTHLY, '2027-01-02')).toBe('INV/2027/01/0001');
    // A back-dated invoice continues its own month.
    expect(await allocateInvoiceNumber(db, orgId, MONTHLY, '2026-12-31')).toBe('INV/2026/12/0003');
    expect(await peekNextInvoiceNumber(db, orgId, MONTHLY, '2026-12-01')).toBe('INV/2026/12/0004');
  });

  it('uses the default format for workspaces without numbering settings', async () => {
    const { db, orgId } = await workspace();
    expect(await allocateInvoiceNumber(db, orgId, undefined, '2026-12-03')).toBe('INV/2026/12/0001');
  });

  it('never hands out the same number to concurrent saves', async () => {
    const { db, orgId } = await workspace();
    const numbers = await Promise.all(Array.from({ length: 8 }, () => allocateInvoiceNumber(db, orgId, MONTHLY, '2026-12-03')));
    expect(new Set(numbers).size).toBe(8);
    expect([...numbers].sort()).toEqual(Array.from({ length: 8 }, (_, i) => `INV/2026/12/000${i + 1}`));
  });

  it('skips numbers already typed by hand', async () => {
    const { db, uid, orgId } = await workspace();
    await addDoc(collection(db, `organizations/${orgId}/invoices`), invoice(uid, 'INV/2026/12/0001'));
    expect(await allocateInvoiceNumber(db, orgId, MONTHLY, '2026-12-03')).toBe('INV/2026/12/0002');
  });
});

describe('isInvoiceNumberTaken', () => {
  it('ignores case, spaces and the invoice being edited; finds invoices without a key', async () => {
    const { db, uid, orgId } = await workspace();
    const ref = await addDoc(collection(db, `organizations/${orgId}/invoices`), invoice(uid, 'INV-2026-7'));
    await addDoc(collection(db, `organizations/${orgId}/invoices`), invoice(uid, 'OLD-1', false));

    expect(await isInvoiceNumberTaken(db, orgId, ' inv-2026-7 ')).toBe(true);
    expect(await isInvoiceNumberTaken(db, orgId, 'INV-2026-7', ref.id)).toBe(false);
    expect(await isInvoiceNumberTaken(db, orgId, 'OLD-1')).toBe(true);
    expect(await isInvoiceNumberTaken(db, orgId, 'INV-2026-8')).toBe(false);
  });
});
