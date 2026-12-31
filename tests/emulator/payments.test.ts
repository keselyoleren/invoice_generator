import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, initializeFirestore } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { bootstrapWorkspace } from '../../src/services/workspace';
import { addPayment, markPaid, removePayment, saveInvoice, withTotals } from '../../src/services/invoices';
import { repairMovedDownPayments } from '../../src/services/payments';
import { invoiceBalance } from '../../src/utils/payments';
import type { InvoiceFormData } from '../../src/types/invoice';
import { createTestEnv, PROJECT_ID } from './setup';

// Balances as the app keeps them, under the real rules and WITHOUT Cloud
// Functions: this suite starts only the Auth and Firestore emulators.

let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
let n = 0;
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

const connect = (label: string) => {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `payments-${label}-${++n}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  return { auth, db };
};

/** A workspace with its owner, and a staff member on a device of their own. */
const workspace = async () => {
  const owner = connect('owner');
  const email = `pay${n}-${Date.now()}@test.local`;
  const { user } = await createUserWithEmailAndPassword(owner.auth, email, 'test-pass-123');
  const { orgId } = await bootstrapWorkspace(owner.db, { uid: user.uid, email, displayName: 'Rina' });
  const uid = user.uid;
  const db = owner.db;

  const read = async (id: string) => {
    const snap = await getDoc(doc(db, `organizations/${orgId}/invoices/${id}`));
    const invoice = withTotals(id, snap.data() ?? {});
    return { status: invoice.status, amountPaid: invoice.amountPaid, balance: invoiceBalance(invoice), due: invoice.balanceDue };
  };
  const payments = async (id: string) =>
    (await getDocs(collection(db, `organizations/${orgId}/invoices/${id}/payments`))).docs.map(d => ({ id: d.id, ...d.data() }) as { id: string; amount: number; source: string });
  const save = (data: InvoiceFormData, id?: string) =>
    saveInvoice(db, orgId, uid, data, { invoiceNumber: data.invoiceNumber, invoiceNumberKey: data.invoiceNumber.toLowerCase() }, id);
  /** An invoice as the version now in production stores it. */
  const seed = (id: string, extra: Record<string, unknown>) =>
    env.withSecurityRulesDisabled(ctx =>
      ctx.firestore().doc(`organizations/${orgId}/invoices/${id}`).set({ ...form(), createdAt: 't', createdBy: uid, ...extra })
    );
  const staff = async () => {
    const other = connect('staff');
    const cred = await createUserWithEmailAndPassword(other.auth, `staff${n}-${Date.now()}@test.local`, 'test-pass-123');
    await env.withSecurityRulesDisabled(ctx =>
      ctx.firestore().doc(`organizations/${orgId}/members/${cred.user.uid}`).set({ role: 'staff', uid: cred.user.uid, joinedAt: 't' })
    );
    return { db: other.db, uid: cred.user.uid };
  };
  return { db, uid, orgId, read, payments, save, seed, staff };
};

const form = (extra: Partial<InvoiceFormData> = {}): InvoiceFormData =>
  ({
    invoiceNumber: 'INV-1',
    date: '2026-12-01',
    dueDate: '2026-12-15',
    customer: { name: 'Rina', email: '', address: '' },
    business: { name: 'Studio', email: '', address: '' },
    items: [{ id: 'a', description: 'Desain', quantity: 1, price: 1_000_000, tax: 0 }],
    notes: '',
    terms: '',
    status: 'sent',
    downPaymentMode: 'percentage',
    downPaymentPercentage: 0,
    downPaymentAmount: 0,
    invoiceType: 'full',
    currency: 'idr',
    language: 'id',
    ...extra,
  }) as InvoiceFormData;
const dp = (amount: number, extra: Partial<InvoiceFormData> = {}) =>
  form({ status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: amount, ...extra });
const cash = (amount: number) => ({ amount, date: '2026-12-05', method: 'transfer' as const });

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

describe('balances without Cloud Functions', () => {
  it('a new invoice with a down payment owes the rest', async () => {
    const w = await workspace();
    const invoice = await w.save(dp(400_000));
    expect(invoice).toMatchObject({ status: 'partially_paid', amountPaid: 400_000, balanceDue: 600_000 });
    expect(await w.read(invoice.id)).toEqual({ status: 'partially_paid', amountPaid: 400_000, balance: 600_000, due: 600_000 });
    expect(await w.payments(invoice.id)).toMatchObject([{ amount: 400_000, source: 'down_payment' }]);

    // Saved again unchanged, the down payment is not counted twice.
    await w.save(dp(400_000), invoice.id);
    expect(await w.read(invoice.id)).toMatchObject({ amountPaid: 400_000, balance: 600_000 });
    // Saved as paid, the rest is recorded.
    await w.save(form({ status: 'paid' }), invoice.id);
    expect(await w.read(invoice.id)).toEqual({ status: 'paid', amountPaid: 1_000_000, balance: 0, due: 0 });
    // A higher total later leaves the difference open.
    await w.save(form({ status: 'sent', items: [{ id: 'a', description: 'Desain', quantity: 1, price: 1_200_000, tax: 0 }] }), invoice.id);
    expect(await w.read(invoice.id)).toMatchObject({ status: 'partially_paid', balance: 200_000 });
  });

  it('an invoice without payments stays as it is', async () => {
    const w = await workspace();
    const { id } = await w.save(form());
    expect(await w.read(id)).toEqual({ status: 'sent', amountPaid: undefined, balance: 1_000_000, due: 1_000_000 });
    expect(await w.payments(id)).toEqual([]);
    expect((await w.save(form({ status: 'draft' }))).status).toBe('draft');
  });

  it('follows instalments up to paid, and back when they are removed', async () => {
    const w = await workspace();
    const { id } = await w.save(form());
    await addPayment(w.db, w.orgId, w.uid, id, 'p1', cash(300_000));
    expect(await w.read(id)).toMatchObject({ status: 'partially_paid', amountPaid: 300_000, balance: 700_000 });
    await addPayment(w.db, w.orgId, w.uid, id, 'p2', cash(700_000));
    expect(await w.read(id)).toMatchObject({ status: 'paid', balance: 0, due: 0 });
    await removePayment(w.db, w.orgId, w.uid, id, 'p2');
    expect(await w.read(id)).toMatchObject({ status: 'partially_paid', amountPaid: 300_000 });
    await removePayment(w.db, w.orgId, w.uid, id, 'p1');
    expect(await w.read(id)).toMatchObject({ status: 'sent', amountPaid: 0, balance: 1_000_000 });
    await removePayment(w.db, w.orgId, w.uid, id, 'p1');
    expect(await w.read(id)).toMatchObject({ status: 'sent', amountPaid: 0 });
  });

  it('counts payments that two people record at the same time', async () => {
    const w = await workspace();
    const other = await w.staff();
    const { id } = await w.save(form());
    await Promise.all([
      addPayment(w.db, w.orgId, w.uid, id, 'p1', cash(100_000)),
      addPayment(other.db, w.orgId, other.uid, id, 'p2', cash(250_000)),
      addPayment(w.db, w.orgId, w.uid, id, 'p3', cash(50_000)),
    ]);
    expect(await w.payments(id)).toHaveLength(3);
    expect(await w.read(id)).toMatchObject({ status: 'partially_paid', amountPaid: 400_000, balance: 600_000 });
  });
});

describe('down payments stored by the version now in production', () => {
  const stored = { status: 'partially_paid', downPaymentMode: 'amount', downPaymentPercentage: 40, downPaymentAmount: 400_000 };

  it('count as they are, without being moved', async () => {
    const w = await workspace();
    await w.seed('old', stored);
    expect(await repairMovedDownPayments(w.db, w.orgId)).toBeNull();
    expect(await w.read('old')).toMatchObject({ status: 'partially_paid', balance: 600_000, due: 600_000 });
    expect(await w.payments('old')).toEqual([]);
    expect((await getDoc(doc(w.db, `organizations/${w.orgId}/invoices/old`))).data()).toMatchObject(stored);
  });

  it('become a payment record once when the invoice is paid, marked paid or saved', async () => {
    const w = await workspace();
    for (const id of ['pay', 'mark', 'edit', 'percent']) await w.seed(id, stored);
    await w.seed('percent', { ...stored, downPaymentMode: 'percentage', downPaymentAmount: 0 });

    await addPayment(w.db, w.orgId, w.uid, 'pay', 'p1', cash(100_000));
    expect(await w.read('pay')).toMatchObject({ status: 'partially_paid', amountPaid: 500_000, balance: 500_000, due: 500_000 });
    await addPayment(w.db, w.orgId, w.uid, 'percent', 'p1', cash(100_000));
    expect(await w.read('percent')).toMatchObject({ amountPaid: 500_000, balance: 500_000 });
    await markPaid(w.db, w.orgId, w.uid, 'mark');
    expect(await w.read('mark')).toMatchObject({ status: 'paid', amountPaid: 1_000_000, balance: 0 });
    expect((await w.payments('mark')).map(p => p.amount).sort()).toEqual([400_000, 600_000]);
    await w.save(dp(400_000), 'edit');
    expect(await w.read('edit')).toMatchObject({ status: 'partially_paid', amountPaid: 400_000, balance: 600_000 });
    expect(await w.payments('edit')).toHaveLength(1);
  });

  it('are counted again where a development version had already moved them', async () => {
    const w = await workspace();
    await w.seed('moved', { status: 'partially_paid' });
    await w.seed('open', { status: 'sent' });
    await w.seed('paid', { status: 'paid' });
    await env.withSecurityRulesDisabled(async ctx => {
      const f = ctx.firestore();
      await f.doc(`organizations/${w.orgId}/invoices/moved/payments/p1`).set({ ...cash(400_000), source: 'down_payment', createdAt: 't', createdBy: w.uid });
      await f.doc(`organizations/${w.orgId}`).update({ paymentsMigratedAt: '2026-12-04T00:00:00.000Z' });
    });
    expect((await w.read('moved')).balance).toBe(1_000_000);
    expect(await repairMovedDownPayments(w.db, w.orgId)).toBe(1);
    expect(await w.read('moved')).toMatchObject({ status: 'partially_paid', amountPaid: 400_000, balance: 600_000 });
    expect(await w.read('open')).toMatchObject({ status: 'sent' });
    expect(await w.read('paid')).toMatchObject({ status: 'paid' });
    expect(await repairMovedDownPayments(w.db, w.orgId)).toBeNull();
  });
});

describe('settlement invoices', () => {
  it('pay off their DP invoice, once', async () => {
    const w = await workspace();
    const parent = await w.save(dp(400_000, { invoiceType: 'dp' }));
    const settlement = form({ invoiceNumber: 'INV-2', invoiceType: 'pelunasan', parentInvoiceId: parent.id, parentInvoiceNumber: 'INV-1' });
    const { id } = await w.save(settlement);
    expect(await w.read(parent.id)).toMatchObject({ balance: 600_000 });
    await markPaid(w.db, w.orgId, w.uid, id);
    expect((await w.read(id)).status).toBe('paid');
    expect(await w.payments(id)).toEqual([]);
    expect(await w.read(parent.id)).toMatchObject({ status: 'paid', amountPaid: 1_000_000, balance: 0 });
    await w.save({ ...settlement, status: 'paid' }, id);
    expect(await w.payments(parent.id)).toHaveLength(2);
  });

  it('also when saved as paid, for a DP invoice of an earlier version', async () => {
    const w = await workspace();
    await w.seed('old', { status: 'partially_paid', invoiceType: 'dp', downPaymentMode: 'amount', downPaymentAmount: 400_000 });
    await w.save(form({ invoiceNumber: 'INV-2', status: 'paid', invoiceType: 'pelunasan', parentInvoiceId: 'old', parentInvoiceNumber: 'INV-1' }));
    expect(await w.read('old')).toMatchObject({ status: 'paid', amountPaid: 1_000_000, balance: 0 });
    expect(await w.payments('old')).toHaveLength(2);
  });

  it('can be saved when their DP invoice is gone', async () => {
    const w = await workspace();
    const saved = await w.save(form({ status: 'paid', invoiceType: 'pelunasan', parentInvoiceId: 'gone', parentInvoiceNumber: 'INV-0' }));
    expect(saved.status).toBe('paid');
  });
});
