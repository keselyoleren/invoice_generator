import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv } from './setup';

let env: RulesTestEnvironment;

const ORG = 'org1';
const org = {
  name: 'Klei Mate',
  email: '',
  phone: '',
  address: '',
  logo: '',
  bankAccounts: [],
  defaults: { currency: 'idr', language: 'id', notes: '', terms: '', dueDays: 30 },
  plan: 'free',
  ownerId: 'owner',
  createdAt: 't',
  updatedAt: 't',
};

/** Totals as the Cloud Function stores them; the app never writes these. */
const serverTotals = { subtotal: 100, taxTotal: 0, total: 100, balanceDue: 100 };

/** A complete, valid workspace invoice as the app writes it (no totals). */
const invoice = (createdBy: string, extra: Record<string, unknown> = {}) => ({
  invoiceNumber: 'INV/2026/12/0001',
  invoiceNumberKey: 'inv/2026/12/0001',
  date: '2026-12-03',
  dueDate: '2026-12-17',
  customer: { name: 'C', email: '', address: '' },
  business: { name: 'B', email: '', address: '' },
  items: [{ id: 'a', description: 'Mug', quantity: 1, price: 100 }],
  notes: '',
  terms: '',
  status: 'sent',
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  updatedAt: 't',
  createdBy,
  ...extra,
});

const db = (uid?: string) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

beforeAll(async () => {
  env = await createTestEnv();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    await f.doc(`organizations/${ORG}`).set(org);
    for (const [uid, role] of [['owner', 'owner'], ['admin', 'admin'], ['staff', 'staff'], ['viewer', 'viewer']]) {
      await f.doc(`organizations/${ORG}/members/${uid}`).set({ role });
    }
    await f.doc(`organizations/${ORG}/invoices/inv1`).set(invoice('staff', serverTotals));
    await f.doc('invoices/legacy1').set({ userId: 'owner', total: 5 });
  });
});

describe('users', () => {
  it('lets a user manage only their own profile', async () => {
    await assertSucceeds(db('a').doc('users/a').set({ activeOrgId: 'x' }));
    await assertSucceeds(db('a').doc('users/a').get());
    await assertFails(db('a').doc('users/b').get());
    await assertFails(db('a').doc('users/b').set({ activeOrgId: 'x' }));
    await assertFails(db().doc('users/a').get());
  });
});

describe('creating a workspace', () => {
  const create = (uid: string, orgId: string, data: object, role = 'owner') => {
    const f = db(uid);
    const batch = f.batch();
    batch.set(f.doc(`organizations/${orgId}`), data);
    batch.set(f.doc(`organizations/${orgId}/members/${uid}`), { role });
    return batch.commit();
  };

  it('succeeds together with the owner membership', async () => {
    await assertSucceeds(create('new', 'org2', { ...org, ownerId: 'new' }));
  });

  it('fails without the membership in the same batch', async () => {
    await assertFails(db('new').doc('organizations/org2').set({ ...org, ownerId: 'new' }));
  });

  it('fails for a paid plan, someone else as owner, or a non-owner role', async () => {
    await assertFails(create('new', 'org2', { ...org, ownerId: 'new', plan: 'pro' }));
    await assertFails(create('new', 'org2', { ...org, ownerId: 'someone' }));
    await assertFails(create('new', 'org2', { ...org, ownerId: 'new' }, 'admin'));
  });

  it("does not let anyone join an existing workspace as owner", async () => {
    await assertFails(db('intruder').doc(`organizations/${ORG}/members/intruder`).set({ role: 'owner' }));
    await assertFails(create('intruder', ORG, { ...org, ownerId: 'intruder' }));
  });
});

describe('workspace profile', () => {
  it('is readable by members only', async () => {
    await assertSucceeds(db('viewer').doc(`organizations/${ORG}`).get());
    await assertFails(db('stranger').doc(`organizations/${ORG}`).get());
  });

  it('is editable by owner and admin, not staff or viewer', async () => {
    await assertSucceeds(db('owner').doc(`organizations/${ORG}`).update({ name: 'Baru' }));
    await assertSucceeds(db('admin').doc(`organizations/${ORG}`).update({ name: 'Baru 2' }));
    await assertFails(db('staff').doc(`organizations/${ORG}`).update({ name: 'x' }));
    await assertFails(db('viewer').doc(`organizations/${ORG}`).update({ name: 'x' }));
  });

  it('never lets the client change plan or owner', async () => {
    await assertFails(db('owner').doc(`organizations/${ORG}`).update({ plan: 'business' }));
    await assertFails(db('owner').doc(`organizations/${ORG}`).update({ ownerId: 'admin' }));
  });

  it('cannot be deleted from the client', async () => {
    await assertFails(db('owner').doc(`organizations/${ORG}`).delete());
  });
});

describe('members', () => {
  it('are visible to members, and anyone can check their own membership', async () => {
    await assertSucceeds(db('viewer').doc(`organizations/${ORG}/members/owner`).get());
    await assertSucceeds(db('stranger').doc(`organizations/${ORG}/members/stranger`).get());
    await assertFails(db('stranger').doc(`organizations/${ORG}/members/owner`).get());
  });

  it('cannot change their own role', async () => {
    await assertFails(db('staff').doc(`organizations/${ORG}/members/staff`).update({ role: 'owner' }));
  });
});

describe('workspace invoices', () => {
  const inv = (createdBy: string) => invoice(createdBy);

  it('are readable by members only', async () => {
    await assertSucceeds(db('viewer').collection(`organizations/${ORG}/invoices`).get());
    await assertFails(db('stranger').collection(`organizations/${ORG}/invoices`).get());
    await assertFails(db('stranger').doc(`organizations/${ORG}/invoices/inv1`).get());
  });

  it('can be created by owner, admin and staff as themselves', async () => {
    for (const uid of ['owner', 'admin', 'staff']) {
      await assertSucceeds(db(uid).collection(`organizations/${ORG}/invoices`).add(inv(uid)));
    }
    await assertFails(db('staff').collection(`organizations/${ORG}/invoices`).add(inv('owner')));
    await assertFails(db('viewer').collection(`organizations/${ORG}/invoices`).add(inv('viewer')));
    await assertFails(db('stranger').collection(`organizations/${ORG}/invoices`).add(inv('stranger')));
  });

  it('can be edited by staff, but createdBy is fixed', async () => {
    await assertSucceeds(db('staff').doc(`organizations/${ORG}/invoices/inv1`).update({ notes: 'a' }));
    await assertFails(db('staff').doc(`organizations/${ORG}/invoices/inv1`).update({ createdBy: 'owner' }));
    await assertFails(db('viewer').doc(`organizations/${ORG}/invoices/inv1`).update({ notes: 'b' }));
  });

  it('can be deleted by owner and admin only', async () => {
    await assertFails(db('staff').doc(`organizations/${ORG}/invoices/inv1`).delete());
    await assertFails(db('viewer').doc(`organizations/${ORG}/invoices/inv1`).delete());
    await assertSucceeds(db('admin').doc(`organizations/${ORG}/invoices/inv1`).delete());
  });
});

describe('customers', () => {
  const customer = (createdBy: string, extra: Record<string, unknown> = {}) => ({
    name: 'Toko Sinar',
    nameKey: 'toko sinar',
    email: 'halo@sinar.test',
    phone: '0811',
    address: 'Jl. Melati 1',
    createdAt: 't',
    updatedAt: 't',
    createdBy,
    ...extra,
  });
  const col = (uid: string) => db(uid).collection(`organizations/${ORG}/customers`);

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(`organizations/${ORG}/customers/c1`).set(customer('staff')));
  });

  it('are readable by members only', async () => {
    await assertSucceeds(col('viewer').get());
    await assertFails(col('stranger').get());
  });

  it('can be created by owner, admin and staff as themselves, with a valid shape', async () => {
    for (const uid of ['owner', 'admin', 'staff']) await assertSucceeds(col(uid).add(customer(uid)));
    await assertSucceeds(col('staff').add(customer('staff', { taxId: '01.234.567.8-901.000', notes: 'VIP', importedAt: 't' })));
    await assertFails(col('staff').add(customer('owner')));
    await assertFails(col('viewer').add(customer('viewer')));
    await assertFails(col('staff').add(customer('staff', { name: '' })));
    await assertFails(col('staff').add(customer('staff', { name: 'x'.repeat(201) })));
    await assertFails(col('staff').add(customer('staff', { balance: 5 })));
    await assertFails(col('staff').add(customer('staff', { phone: 811 })));
  });

  it('can be edited by staff, but createdBy and createdAt are fixed', async () => {
    const ref = (uid: string) => db(uid).doc(`organizations/${ORG}/customers/c1`);
    await assertSucceeds(ref('staff').update({ phone: '0812', updatedAt: 'u' }));
    await assertFails(ref('staff').update({ createdBy: 'owner' }));
    await assertFails(ref('staff').update({ createdAt: 'x' }));
    await assertFails(ref('viewer').update({ phone: '0813' }));
  });

  it('can be deleted by owner and admin only', async () => {
    await assertFails(db('staff').doc(`organizations/${ORG}/customers/c1`).delete());
    await assertSucceeds(db('admin').doc(`organizations/${ORG}/customers/c1`).delete());
  });

  it('can be linked from an invoice', async () => {
    await assertSucceeds(db('staff').collection(`organizations/${ORG}/invoices`).add(invoice('staff', { customerId: 'c1' })));
    await assertFails(db('staff').collection(`organizations/${ORG}/invoices`).add(invoice('staff', { customerId: 5 })));
  });
});

describe('products (F5-02)', () => {
  const product = (createdBy: string, extra: Record<string, unknown> = {}) => ({
    name: 'Desain logo',
    nameKey: 'desain logo',
    price: 2500000,
    currency: 'idr',
    tax: 11,
    createdAt: 't',
    updatedAt: 't',
    createdBy,
    ...extra,
  });
  const col = (uid: string) => db(uid).collection(`organizations/${ORG}/products`);
  const ref = (uid: string) => db(uid).doc(`organizations/${ORG}/products/p1`);

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(`organizations/${ORG}/products/p1`).set(product('staff')));
  });

  it('are readable by members only', async () => {
    await assertSucceeds(col('viewer').get());
    await assertFails(col('stranger').get());
  });

  it('can be created by owner, admin and staff as themselves, with a valid shape', async () => {
    for (const uid of ['owner', 'admin', 'staff']) await assertSucceeds(col(uid).add(product(uid)));
    await assertSucceeds(col('staff').add(product('staff', { notes: 'per konsep', currency: 'usd', tax: 0, price: 0 })));
    await assertFails(col('staff').add(product('owner')));
    await assertFails(col('viewer').add(product('viewer')));
    await assertFails(col('staff').add(product('staff', { name: '' })));
    await assertFails(col('staff').add(product('staff', { name: 'x'.repeat(501) })));
    await assertFails(col('staff').add(product('staff', { price: -1 })));
    await assertFails(col('staff').add(product('staff', { price: '2500000' })));
    await assertFails(col('staff').add(product('staff', { tax: 101 })));
    await assertFails(col('staff').add(product('staff', { currency: 'eur' })));
    await assertFails(col('staff').add(product('staff', { stock: 5 })));
  });

  it('can be edited by staff, but createdBy and createdAt are fixed', async () => {
    await assertSucceeds(ref('staff').update({ price: 3000000, notes: '', updatedAt: 'u' }));
    await assertFails(ref('staff').update({ createdBy: 'owner' }));
    await assertFails(ref('staff').update({ createdAt: 'x' }));
    await assertFails(ref('viewer').update({ price: 1 }));
  });

  it('can be deleted by owner and admin only', async () => {
    await assertFails(ref('staff').delete());
    await assertSucceeds(ref('admin').delete());
  });
});

describe('orders from a Google Sheet', () => {
  const connection = (connectedBy: string, extra: Record<string, unknown> = {}) => ({
    spreadsheetId: 'abc', spreadsheetName: 'Pesanan', tab: 'Pesanan', columns: { name: 'Nama', product: 'Produk' }, acceptedStatus: '',
    connectedAt: 't', connectedBy, ...extra,
  });
  const GROUP = 'a'.repeat(32);
  const handled = (createdBy: string, extra: Record<string, unknown> = {}) => ({
    groupId: GROUP, customerName: 'Rina', items: [{ description: 'Mug', quantity: 1 }], invoiceId: 'inv1', invoiceNumber: 'INV/1', createdAt: 't', createdBy, ...extra,
  });
  const sheet = (uid?: string) => db(uid).doc(`organizations/${ORG}/settings/orderSheet`);
  const record = (uid: string, id = `${GROUP}-1`) => db(uid).doc(`organizations/${ORG}/orderImports/${id}`);

  it('lets owners and admins connect a sheet, and members see it', async () => {
    await assertFails(sheet('staff').set(connection('staff')));
    await assertFails(sheet('owner').set(connection('admin')));
    await assertFails(sheet('owner').set(connection('owner', { accessToken: 'x' })));
    await assertFails(sheet('owner').set(connection('owner', { columns: { other: 'x' } })));
    await assertSucceeds(sheet('admin').set(connection('admin')));
    await assertSucceeds(sheet('owner').set(connection('owner', { tab: 'Lain' })));
    await assertSucceeds(sheet('viewer').get());
    await assertFails(sheet('stranger').get());
    await assertFails(sheet().get());
    await assertFails(db('owner').doc(`organizations/${ORG}/settings/other`).set({ a: 1 }));
    await assertFails(sheet('staff').delete());
    await assertSucceeds(sheet('owner').delete());
  });

  it('lets staff record a handled order once', async () => {
    await assertFails(record('viewer').set(handled('viewer')));
    await assertFails(record('staff').set(handled('owner')));
    await assertFails(record('staff', 'something-else').set(handled('staff')));
    await assertFails(record('staff').set(handled('staff', { total: 5 })));
    await assertSucceeds(record('staff').set(handled('staff')));
    await assertFails(record('owner').set(handled('owner')));
    await assertFails(record('owner').update({ invoiceId: 'x' }));
    await assertSucceeds(record('viewer').get());
    await assertFails(record('stranger').get());
    await assertFails(record('viewer').delete());
    await assertSucceeds(record('staff').delete());
  });
});

describe('public links and sending (F5-03, F5-04)', () => {
  const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
  const invRef = (uid: string) => db(uid).doc(`organizations/${ORG}/invoices/inv1`);

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(ctx =>
      ctx.firestore().doc(`publicInvoices/${TOKEN}`).set({ orgId: ORG, invoiceId: 'inv1', invoice: { invoiceNumber: 'X' } })
    );
  });

  it('lets anyone open a public invoice by its exact token, but never list or write them', async () => {
    await assertSucceeds(db().doc(`publicInvoices/${TOKEN}`).get());
    await assertSucceeds(db('stranger').doc(`publicInvoices/${TOKEN}`).get());
    await assertFails(db().collection('publicInvoices').get());
    await assertFails(db('owner').collection('publicInvoices').get());
    await assertFails(db('owner').doc(`publicInvoices/${TOKEN}`).set({ orgId: ORG, invoiceId: 'inv1', invoice: {} }));
    await assertFails(db('owner').doc(`publicInvoices/${TOKEN}`).delete());
  });

  it('lets staff set or remove a well-formed token and pick a template', async () => {
    await assertSucceeds(invRef('staff').update({ publicToken: TOKEN, template: 'classic' }));
    await assertFails(invRef('staff').update({ publicToken: 'short' }));
    await assertFails(invRef('staff').update({ publicToken: `${TOKEN.slice(0, 31)}-` }));
    await assertFails(invRef('staff').update({ template: 'fancy' }));
    await assertFails(invRef('viewer').update({ publicToken: TOKEN }));
  });

  it('keeps view tracking and the email count to the server', async () => {
    await assertFails(invRef('staff').update({ viewedAt: 't' }));
    await assertFails(invRef('staff').update({ lastViewedAt: 't' }));
    await assertFails(invRef('staff').update({ viewCount: 3 }));
    await assertFails(invRef('staff').update({ sendCount: 3 }));
    await assertFails(invRef('staff').update({ pendingClaims: 0 }));
  });

  it('lets members log WhatsApp and link sends, never emails', async () => {
    const col = (uid: string) => db(uid).collection(`organizations/${ORG}/invoices/inv1/deliveries`);
    const entry = (uid: string, extra: Record<string, unknown> = {}) => ({ channel: 'whatsapp', to: '62812', status: 'opened', createdAt: 't', createdBy: uid, ...extra });
    await assertSucceeds(col('staff').add(entry('staff')));
    await assertSucceeds(col('owner').add(entry('owner', { channel: 'link', to: '', status: 'copied' })));
    await assertFails(col('staff').add(entry('staff', { channel: 'email', status: 'sent' })));
    await assertFails(col('staff').add(entry('owner')));
    await assertFails(col('viewer').add(entry('viewer')));
    await assertFails(col('staff').add(entry('staff', { extra: 1 })));
    await assertSucceeds(col('staff').add(entry('staff', { purpose: 'reminder' })));
    await assertFails(col('staff').add(entry('staff', { purpose: 'other' })));
    await assertFails(col('staff').add(entry('staff', { channel: 'link', to: '', status: 'copied', purpose: 'reminder' })));
    await assertSucceeds(col('viewer').get());
    await assertFails(col('stranger').get());
  });

  it('accepts message templates of the right shape in the workspace profile', async () => {
    const orgRef = (uid: string) => db(uid).doc(`organizations/${ORG}`);
    await assertSucceeds(orgRef('owner').update({ messages: { whatsapp: 'Halo {pelanggan}', emailSubject: '', emailBody: '' } }));
    await assertFails(orgRef('owner').update({ messages: { whatsapp: 'x'.repeat(2001) } }));
    await assertFails(orgRef('owner').update({ messages: { sms: 'x' } }));
    await assertSucceeds(orgRef('owner').update({ messages: { whatsapp: '', emailSubject: '', emailBody: '', reminder: 'Halo {pelanggan}, {sisa}' } }));
    await assertFails(orgRef('owner').update({ messages: { reminder: 'x'.repeat(2001) } }));
    await assertFails(orgRef('staff').update({ messages: { whatsapp: 'x' } }));
  });
});

describe('isolation between workspaces', () => {
  // bob owns orgB; the members of ORG have no role there, and bob none in ORG.
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const f = ctx.firestore();
      await f.doc('organizations/orgB').set({ ...org, name: 'Toko B', ownerId: 'bob' });
      await f.doc('organizations/orgB/members/bob').set({ role: 'owner' });
      await f.doc('organizations/orgB/invoices/b1').set(invoice('bob', serverTotals));
      await f.doc('organizations/orgB/assets/logoB').set({ kind: 'logo', dataUrl: 'data:image/png;base64,AA', contentType: 'image/png', createdAt: 't', createdBy: 'bob' });
      await f.doc('organizations/orgB/counters/invoice-2026-12').set({ seq: 3, updatedAt: 't' });
    });
  });

  it('a user cannot read another workspace', async () => {
    for (const uid of ['owner', 'admin', 'staff', 'viewer']) {
      await assertFails(db(uid).doc('organizations/orgB').get());
      await assertFails(db(uid).collection('organizations/orgB/invoices').get());
      await assertFails(db(uid).doc('organizations/orgB/invoices/b1').get());
      await assertFails(db(uid).collection('organizations/orgB/members').get());
      await assertFails(db(uid).doc('organizations/orgB/assets/logoB').get());
      await assertFails(db(uid).doc('organizations/orgB/counters/invoice-2026-12').get());
    }
    await assertFails(db('bob').collection(`organizations/${ORG}/invoices`).get());
    await assertFails(db('bob').doc(`organizations/${ORG}`).get());
  });

  it('a user cannot write into another workspace', async () => {
    await assertFails(db('owner').collection('organizations/orgB/invoices').add(invoice('owner')));
    await assertFails(db('owner').doc('organizations/orgB/invoices/b1').update({ notes: 'x' }));
    await assertFails(db('owner').doc('organizations/orgB/invoices/b1').delete());
    await assertFails(db('owner').doc('organizations/orgB').update({ name: 'Diambil' }));
    await assertFails(db('owner').doc('organizations/orgB/counters/invoice-2026-12').set({ seq: 4, updatedAt: 't' }));
    await assertFails(db('owner').doc('organizations/orgB/assets/x').set({ kind: 'logo', dataUrl: 'data:image/png;base64,AA', contentType: 'image/png', createdAt: 't', createdBy: 'owner' }));
    for (const role of ['owner', 'admin', 'staff', 'viewer']) {
      await assertFails(db('owner').doc('organizations/orgB/members/owner').set({ role }));
    }
  });

  it('a workspace cannot point its logo or QRIS at another workspace', async () => {
    await assertFails(db('owner').doc(`organizations/${ORG}`).update({ logo: 'asset:orgB/logoB' }));
    await assertFails(db('owner').doc(`organizations/${ORG}`).update({ qris: 'asset:orgB/logoB' }));
  });

  it('signed-out visitors see nothing', async () => {
    await assertFails(db().doc(`organizations/${ORG}`).get());
    await assertFails(db().collection(`organizations/${ORG}/invoices`).get());
    await assertFails(db().doc('users/owner').get());
  });
});

describe('invoice schema', () => {
  const col = () => db('staff').collection(`organizations/${ORG}/invoices`);

  it('accepts a complete invoice and the optional fields the app writes', async () => {
    await assertSucceeds(col().add(invoice('staff')));
    await assertSucceeds(col().add(invoice('staff', {
      status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 50, downPaymentPercentage: 50,
      invoiceType: 'pelunasan', parentInvoiceId: 'inv1', parentInvoiceNumber: 'INV/2026/12/0001', currency: 'usd', language: 'en',
    })));
  });

  it('rejects unknown fields, bad values and missing required fields', async () => {
    const bad: Record<string, unknown>[] = [
      { hacked: true },
      { status: 'Dibayar' },
      { status: 'Lunas' },
      { status: 'overdue' },
      { currency: 'IDR' },
      { currency: 'eur' },
      { language: 'fr' },
      { invoiceNumber: '' },
      { invoiceNumber: 'X'.repeat(61) },
      { items: 'banyak' },
      { items: Array.from({ length: 201 }, (_, i) => ({ id: String(i) })) },
      { downPaymentAmount: '100' },
      { downPaymentMode: 'half' },
      { invoiceType: 'gratis' },
      { notes: 'x'.repeat(5001) },
      { customer: 'C' },
    ];
    for (const extra of bad) {
      await assertFails(col().add(invoice('staff', extra)));
    }
    for (const key of ['invoiceNumber', 'date', 'dueDate', 'customer', 'business', 'items', 'status', 'currency', 'language', 'createdAt']) {
      const data: Record<string, unknown> = invoice('staff');
      delete data[key];
      await assertFails(col().add(data));
    }
  });

  it('keeps updates within the schema; createdAt is fixed', async () => {
    const ref = db('staff').doc(`organizations/${ORG}/invoices/inv1`);
    await assertSucceeds(ref.update({ status: 'paid', notes: 'ok', updatedAt: 'u' }));
    await assertFails(ref.update({ hacked: true }));
    await assertFails(ref.update({ status: 'Lunas' }));
    await assertFails(ref.update({ status: 'overdue' }));
    await assertFails(ref.update({ downPaymentAmount: 'banyak' }));
    await assertFails(ref.update({ createdAt: 'lain' }));
  });

  it('never takes totals from the app (F2-07)', async () => {
    for (const key of ['subtotal', 'taxTotal', 'total', 'balanceDue']) {
      await assertFails(col().add(invoice('staff', { [key]: 1 })));
      await assertFails(db('owner').doc(`organizations/${ORG}/invoices/inv1`).update({ [key]: 1 }));
    }
    // Sending the stored totals back unchanged is no change, so a full rewrite still works.
    const ref = db('staff').doc(`organizations/${ORG}/invoices/inv1`);
    await assertSucceeds(ref.set({ ...invoice('staff', serverTotals), notes: 'baru' }));
    await assertFails(ref.set({ ...invoice('staff', serverTotals), total: 1_000_000 }));
  });

  it('lets invoices from earlier app versions be edited without forcing new values', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await ctx.firestore().doc(`organizations/${ORG}/invoices/old`).set(
        invoice('staff', { status: 'Dp', currency: 'IDR', template: 'modern' })
      );
    });
    const ref = db('staff').doc(`organizations/${ORG}/invoices/old`);
    await assertSucceeds(ref.update({ notes: 'diedit' }));
    await assertSucceeds(ref.update({ 'business.logo': 'asset:org1/abc' }));
    await assertFails(ref.update({ status: 'Lunas' }));
    await assertSucceeds(ref.update({ status: 'partially_paid', currency: 'idr' }));
  });
});

describe('workspace schema', () => {
  const ref = (uid = 'owner') => db(uid).doc(`organizations/${ORG}`);

  it('accepts what Settings and onboarding write', async () => {
    await assertSucceeds(ref().update({
      name: 'Toko Sinar', email: 'a@b.c', phone: '0811', address: 'Jl. A',
      bankAccounts: [{ bank: 'BCA', accountNumber: '123', accountName: 'A' }],
      defaults: { currency: 'usd', language: 'en', notes: 'n', terms: 't', dueDays: 14 },
      numbering: { format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' },
      logo: 'asset:org1/abc123', updatedAt: 'u', onboardingCompletedAt: 'u',
    }));
    await assertSucceeds(ref().update({ logo: '', logoMigratedAt: 'u', statusMigratedAt: 'u' }));
    await assertSucceeds(ref().update({ qris: 'asset:org1/qris1' }));
    await assertSucceeds(ref().update({ qris: '' }));
    await assertSucceeds(ref().update({ signature: 'asset:org1/sig1', stamp: 'asset:org1/cap1', signerName: 'Rina', signerTitle: 'Direktur' }));
    await assertSucceeds(ref().update({ signature: '', stamp: '', signerName: '', signerTitle: '' }));
  });

  it('rejects unknown fields and invalid values', async () => {
    const bad: Record<string, unknown>[] = [
      { hacked: true },
      { name: '' },
      { name: 'x'.repeat(121) },
      { bankAccounts: Array.from({ length: 6 }, () => ({ bank: 'B', accountNumber: '1', accountName: 'A' })) },
      { defaults: { ...org.defaults, dueDays: 400 } },
      { defaults: { ...org.defaults, dueDays: 1.5 } },
      { defaults: { ...org.defaults, currency: 'IDR' } },
      { defaults: { ...org.defaults, extra: 1 } },
      { numbering: { format: 'INV-{YYYY}', reset: 'yearly' } },
      { numbering: { format: 'INV-{SEQ}', reset: 'weekly' } },
      { logo: 'data:image/png;base64,AAAA' },
      { logo: 'https://example.com/logo.png' },
      { qris: 'data:image/png;base64,AAAA' },
      { qris: 'https://example.com/qris.png' },
      { qris: 5 },
      { signature: 'data:image/png;base64,AAAA' },
      { stamp: 'https://example.com/cap.png' },
      { stamp: 'asset:orgB/logoB' },
      { signerName: 'x'.repeat(121) },
      { signerTitle: 5 },
      { createdAt: 'lain' },
    ];
    for (const patch of bad) {
      await assertFails(ref().update(patch));
    }
  });

  it('keeps an older inline logo while other fields change', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await ctx.firestore().doc(`organizations/${ORG}`).update({ logo: '/img/logo_keli_mate.jpeg' });
    });
    await assertSucceeds(ref().update({ name: 'Klei Mate Studio' }));
  });

  it('rejects a new workspace with unexpected fields', async () => {
    const f = db('new');
    const batch = f.batch();
    batch.set(f.doc('organizations/org3'), { ...org, ownerId: 'new', hacked: true });
    batch.set(f.doc('organizations/org3/members/new'), { role: 'owner' });
    await assertFails(batch.commit());
  });
});

describe('user profile schema', () => {
  it('accepts known fields only', async () => {
    await assertSucceeds(db('u1').doc('users/u1').set({ activeOrgId: 'o', email: 'e', displayName: 'd', createdAt: 't' }));
    await assertSucceeds(db('u1').doc('users/u1').set({ legacyMigratedAt: 't' }, { merge: true }));
    await assertFails(db('u1').doc('users/u1').set({ isAdmin: true }, { merge: true }));
    await assertFails(db('u2').doc('users/u2').set({ activeOrgId: 'o', role: 'owner' }));
  });
});

describe('invoice counters', () => {
  const c = (uid: string, id = 'invoice-2026-12') => db(uid).doc(`organizations/${ORG}/counters/${id}`);

  it('start at 1 and only ever advance by one', async () => {
    await assertFails(c('staff').set({ seq: 5, updatedAt: 't' }));
    await assertSucceeds(c('staff').set({ seq: 1, updatedAt: 't' }));
    await assertFails(c('staff').set({ seq: 1, updatedAt: 't' }));
    await assertFails(c('staff').set({ seq: 3, updatedAt: 't' }));
    await assertSucceeds(c('admin').set({ seq: 2, updatedAt: 't' }));
    await assertFails(c('owner').set({ seq: 3, updatedAt: 't', extra: true }));
    await assertFails(c('owner').delete());
  });

  it('are written by editors only and read by members', async () => {
    await assertFails(c('viewer').set({ seq: 1, updatedAt: 't' }));
    await assertFails(c('stranger').set({ seq: 1, updatedAt: 't' }));
    await assertFails(c('owner', 'other').set({ seq: 1, updatedAt: 't' }));
    await assertSucceeds(c('owner').set({ seq: 1, updatedAt: 't' }));
    await assertSucceeds(c('viewer').get());
    await assertFails(c('stranger').get());
  });
});

describe('assets', () => {
  const logo = (createdBy: string, extra: object = {}) => ({
    kind: 'logo',
    dataUrl: 'data:image/png;base64,AAAA',
    contentType: 'image/png',
    createdAt: 't',
    createdBy,
    ...extra,
  });

  it('can be created by owner and admin as themselves', async () => {
    await assertSucceeds(db('owner').doc(`organizations/${ORG}/assets/a1`).set(logo('owner')));
    await assertSucceeds(db('admin').doc(`organizations/${ORG}/assets/a2`).set(logo('admin')));
    await assertFails(db('staff').doc(`organizations/${ORG}/assets/a3`).set(logo('staff')));
    await assertFails(db('stranger').doc(`organizations/${ORG}/assets/a4`).set(logo('stranger')));
    await assertFails(db('owner').doc(`organizations/${ORG}/assets/a5`).set(logo('admin')));
  });

  it('can be a QRIS code', async () => {
    await assertSucceeds(db('owner').doc(`organizations/${ORG}/assets/q1`).set(logo('owner', { kind: 'qris' })));
    await assertFails(db('staff').doc(`organizations/${ORG}/assets/q2`).set(logo('staff', { kind: 'qris' })));
  });

  it('can be a signature or a company stamp', async () => {
    await assertSucceeds(db('owner').doc(`organizations/${ORG}/assets/s1`).set(logo('owner', { kind: 'signature' })));
    await assertSucceeds(db('owner').doc(`organizations/${ORG}/assets/c1`).set(logo('owner', { kind: 'stamp' })));
    await assertFails(db('staff').doc(`organizations/${ORG}/assets/c2`).set(logo('staff', { kind: 'stamp' })));
  });

  it('rejects other kinds, content types and oversized images', async () => {
    await assertFails(db('owner').doc(`organizations/${ORG}/assets/b1`).set(logo('owner', { kind: 'proof' })));
    await assertFails(db('owner').doc(`organizations/${ORG}/assets/b2`).set(logo('owner', { contentType: 'text/html' })));
    await assertFails(db('owner').doc(`organizations/${ORG}/assets/b3`).set(logo('owner', { dataUrl: 'x'.repeat(450_001) })));
  });

  it('are readable by members and never change', async () => {
    await assertSucceeds(db('owner').doc(`organizations/${ORG}/assets/c1`).set(logo('owner')));
    await assertSucceeds(db('viewer').doc(`organizations/${ORG}/assets/c1`).get());
    await assertFails(db('stranger').doc(`organizations/${ORG}/assets/c1`).get());
    await assertFails(db('owner').doc(`organizations/${ORG}/assets/c1`).update({ dataUrl: 'data:image/png;base64,BB' }));
    await assertFails(db('owner').doc(`organizations/${ORG}/assets/c1`).delete());
  });
});

describe('payments', () => {
  const path = (id: string) => `organizations/${ORG}/invoices/inv1/payments/${id}`;
  const payment = (createdBy: string, extra: Record<string, unknown> = {}) => ({
    amount: 50,
    date: '2026-12-04',
    method: 'transfer',
    note: 'Cicilan 1',
    source: 'manual',
    createdAt: 't',
    createdBy,
    ...extra,
  });

  it('are recorded by members who may edit invoices, as themselves', async () => {
    await assertSucceeds(db('staff').doc(path('p1')).set(payment('staff')));
    await assertSucceeds(db('owner').doc(path('p2')).set(payment('owner', { proofPath: `organizations/${ORG}/invoices/inv1/payments/p2/bukti.jpg` })));
    await assertFails(db('viewer').doc(path('p3')).set(payment('viewer')));
    await assertFails(db('stranger').doc(path('p4')).set(payment('stranger')));
    await assertFails(db('staff').doc(path('p5')).set(payment('owner')));
  });

  it('must be a positive amount with a date, a known method and a proof next to it', async () => {
    const bad: Record<string, unknown>[] = [
      { amount: 0 },
      { amount: -5 },
      { amount: '50' },
      { amount: 2e12 },
      { date: '4 Des' },
      { method: 'barter' },
      { source: 'gateway' },
      { note: 'x'.repeat(501) },
      { proofPath: 'organizations/orgB/invoices/inv1/payments/p6/x.jpg' },
      { proofPath: `organizations/${ORG}/invoices/inv1/payments/other/x.jpg` },
      { extra: true },
    ];
    for (const patch of bad) await assertFails(db('owner').doc(path('p6')).set(payment('owner', patch)));
  });

  it('are read by members only and never changed', async () => {
    await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path('p1')).set(payment('staff')));
    await assertSucceeds(db('viewer').doc(path('p1')).get());
    await assertFails(db('stranger').doc(path('p1')).get());
    await assertFails(db('owner').doc(path('p1')).update({ amount: 60 }));
  });

  it('are removed by owners and admins, or by staff who recorded them', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      for (const id of ['d1', 'd2', 'd3']) await ctx.firestore().doc(path(id)).set(payment(id === 'd3' ? 'owner' : 'staff'));
    });
    await assertSucceeds(db('staff').doc(path('d1')).delete());
    await assertSucceeds(db('admin').doc(path('d2')).delete());
    await assertFails(db('staff').doc(path('d3')).delete());
    await assertFails(db('viewer').doc(path('d3')).delete());
  });

  it('are added up into amountPaid by members who may record them', async () => {
    const inv = (uid: string, id = 'inv1') => db(uid).doc(`organizations/${ORG}/invoices/${id}`);
    await assertSucceeds(inv('staff').update({ amountPaid: 100, status: 'partially_paid' }));
    await assertSucceeds(inv('owner', 'inv2').set(invoice('owner', { amountPaid: 100 })));
    await assertFails(inv('viewer').update({ amountPaid: 200 }));
    await assertFails(inv('stranger').update({ amountPaid: 200 }));
    for (const amountPaid of [-1, '100', 1e16]) await assertFails(inv('owner').update({ amountPaid }));
    // The totals stay with the server.
    await assertFails(inv('owner').update({ amountPaid: 200, balanceDue: 0 }));
  });
});

describe('payment claims ("Saya sudah bayar")', () => {
  const path = (id: string) => `organizations/${ORG}/invoices/inv1/claims/${id}`;
  const claim = { amount: 50, date: '2026-12-04', method: 'transfer', status: 'pending', createdAt: 't' };

  it('are read by members and written only by the server', async () => {
    await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path('c1')).set(claim));
    await assertSucceeds(db('viewer').doc(path('c1')).get());
    await assertFails(db('stranger').doc(path('c1')).get());
    await assertFails(env.unauthenticatedContext().firestore().doc(path('c1')).get());
    await assertFails(env.unauthenticatedContext().firestore().doc(path('c2')).set(claim));
    await assertFails(db('owner').doc(path('c3')).set(claim));
    await assertFails(db('owner').doc(path('c1')).update({ status: 'accepted' }));
    await assertFails(db('owner').doc(path('c1')).delete());
  });
});

describe('legacy invoices (read-only)', () => {
  it('can be read by their owner, so the workspace migration can copy them', async () => {
    await assertSucceeds(db('owner').doc('invoices/legacy1').get());
    await assertSucceeds(db('owner').collection('invoices').where('userId', '==', 'owner').get());
  });

  it('cannot be written by anyone, owner included', async () => {
    await assertFails(db('owner').doc('invoices/legacy1').update({ total: 6 }));
    await assertFails(db('owner').doc('invoices/legacy1').set({ userId: 'owner', total: 6 }));
    await assertFails(db('owner').collection('invoices').add({ userId: 'owner' }));
    await assertFails(db('owner').doc('invoices/legacy1').delete());
  });

  it('are closed to everyone else', async () => {
    await assertFails(db('staff').doc('invoices/legacy1').get());
    await assertFails(db('staff').collection('invoices').where('userId', '==', 'owner').get());
    await assertFails(db('staff').collection('invoices').add({ userId: 'staff' }));
    await assertFails(db().doc('invoices/legacy1').get());
  });
});

describe('everything else', () => {
  it('is closed', async () => {
    await assertFails(db('owner').doc('secrets/x').get());
    await assertFails(db('owner').doc('secrets/x').set({ a: 1 }));
  });
});
