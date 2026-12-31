import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, Firestore, getDoc, getDocs, initializeFirestore } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { forgetOrderImport, importOrder, orderImportId, removeOrderSheet, saveOrderSheet, skipOrder } from '../../src/services/orders';
import type { Organization } from '../../src/types/organization';
import type { SheetOrder } from '../../src/types/order';
import { createTestEnv, PROJECT_ID } from './setup';

// The order import as the app runs it, under the real rules.

let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
let n = 0;
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

const workspace = async () => {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `orders-${++n}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  const email = `orders${n}-${Date.now()}@test.local`;
  const { user } = await createUserWithEmailAndPassword(auth, email, 'test-pass-123');
  const { orgId } = await bootstrapWorkspace(db, { uid: user.uid, email, displayName: 'Rina' });
  const organization = { id: orgId, ...(await getDoc(doc(db, `organizations/${orgId}`))).data() } as Organization;
  return { db, uid: user.uid, orgId, organization };
};
const all = async (db: Firestore, orgId: string, name: string) =>
  (await getDocs(collection(db, `organizations/${orgId}/${name}`))).docs.map(d => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string });

const order = (extra: Partial<SheetOrder> = {}): SheetOrder => ({
  groupId: 'a'.repeat(32),
  date: '2026-12-31',
  customer: { name: 'Rina Sari', phone: '08110000001', email: '', address: 'Jl. Contoh 1' },
  items: [{ description: 'Keychain Zoa', quantity: 2, price: 60_000, tax: 0 }],
  ...extra,
});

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

describe('importOrder', () => {
  it('makes a draft with number, new customer and record', async () => {
    const { db, uid, orgId, organization } = await workspace();
    const o = order();
    const result = await importOrder(db, orgId, uid, o, orderImportId(o, []), { organization, customers: [] });
    expect(result).toMatchObject({ invoiceNumber: 'INV/2026/12/0001', newCustomer: { name: 'Rina Sari' } });
    const [invoice] = await all(db, orgId, 'invoices');
    const [customer] = await all(db, orgId, 'customers');
    expect(invoice).toMatchObject({ id: result!.invoiceId, status: 'draft', currency: 'idr', date: '2026-12-31', customerId: customer.id, createdBy: uid });
    expect(customer).toMatchObject({ nameKey: 'rina sari', phone: '08110000001' });
    expect(await all(db, orgId, 'orderImports')).toMatchObject([
      { id: `${o.groupId}-1`, invoiceId: invoice.id, invoiceNumber: 'INV/2026/12/0001', items: [{ description: 'Keychain Zoa', quantity: 2 }] },
    ]);
  });

  it('bills an order once, also when imported twice at the same time', async () => {
    const { db, uid, orgId, organization } = await workspace();
    const o = order();
    const run = () => importOrder(db, orgId, uid, o, orderImportId(o, []), { organization, customers: [] });
    const results = await Promise.all([run(), run()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await run()).toBeNull();
    expect(await all(db, orgId, 'invoices')).toHaveLength(1);
    expect(await all(db, orgId, 'customers')).toHaveLength(1);
  });

  it('links a known customer, skips orders, and does one again after forgetting it', async () => {
    const { db, uid, orgId, organization } = await workspace();
    const first = await importOrder(db, orgId, uid, order(), `${'a'.repeat(32)}-1`, { organization, customers: [] });
    const customers = [first!.newCustomer!];
    const second = order({ groupId: 'b'.repeat(32), customer: { name: 'rina sari', phone: '+62 811-0000-001', email: '', address: '' } });
    const id = orderImportId(second, []);
    expect(await skipOrder(db, orgId, uid, second, id)).toBe(true);
    expect(await importOrder(db, orgId, uid, second, id, { organization, customers })).toBeNull();
    await forgetOrderImport(db, orgId, id);
    expect(await importOrder(db, orgId, uid, second, id, { organization, customers })).toMatchObject({ invoiceNumber: 'INV/2026/12/0002' });
    expect(await all(db, orgId, 'customers')).toHaveLength(1);

    const namesake = order({ groupId: 'c'.repeat(32), customer: { name: 'Rina Sari', phone: '08990000009', email: '', address: '' } });
    await importOrder(db, orgId, uid, namesake, `${namesake.groupId}-1`, { organization, customers });
    expect(await all(db, orgId, 'customers')).toHaveLength(2);
  });

  it('saves and removes the connection', async () => {
    const { db, uid, orgId } = await workspace();
    const path = `organizations/${orgId}/settings/orderSheet`;
    await saveOrderSheet(db, orgId, uid, { spreadsheetId: 'abc', spreadsheetName: 'Pesanan', tab: 'Pesanan', columns: { name: 'Nama' }, acceptedStatus: '' });
    expect((await getDoc(doc(db, path))).data()).toMatchObject({ spreadsheetId: 'abc', connectedBy: uid });
    await removeOrderSheet(db, orgId);
    expect((await getDoc(doc(db, path))).exists()).toBe(false);
  });
});
