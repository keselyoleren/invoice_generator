import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv, eventually, PROJECT_ID } from '../emulator/setup';

// Runs against the Auth, Firestore, Storage and Functions emulators (npm run test:functions):
// submitPaymentClaim, resolvePaymentClaim and onClaimDeleted in functions/src/claims.ts.

let env: RulesTestEnvironment;
const ORG = 'orgC';
const TOKEN = 'Cl4imEf6hIj9kLm2nOp5qRs8tUv1wXy4';
const invoicePath = (id: string) => `organizations/${ORG}/invoices/${id}`;
const BUCKET = `${PROJECT_ID}.appspot.com`;
// A JPEG's first bytes are enough for the server's check.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]).toString('base64');

const invoice = (extra: Record<string, unknown> = {}) => ({
  invoiceNumber: 'INV-C',
  date: '2026-12-01',
  dueDate: '2026-12-15',
  customer: { name: 'Rina', email: '', address: '' },
  business: { name: 'Studio', email: '', address: '' },
  items: [{ id: 'a', description: 'Desain', quantity: 1, price: 900_000 }],
  status: 'sent',
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  createdBy: 'owner',
  publicToken: TOKEN,
  ...extra,
});

const read = async (path: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async ctx => {
    const snap = await ctx.firestore().doc(path).get();
    data = snap.exists ? snap.data() : undefined;
  });
  return data;
};
const list = async (path: string) => {
  let docs: (Record<string, unknown> & { id: string })[] = [];
  await env.withSecurityRulesDisabled(async ctx => {
    docs = (await ctx.firestore().collection(path).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  });
  return docs;
};
const write = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).set(data));
const update = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).update(data));
const remove = (path: string) => env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).delete());

const callable = async (name: string, data: unknown, idToken?: string) => {
  const res = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/us-west2/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ data }),
  });
  return (await res.json()) as { result?: Record<string, unknown>; error?: { status: string; message: string } };
};

const signUp = async (email: string) => {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123', returnSecureToken: true }),
  });
  const body = (await res.json()) as { idToken: string; localId: string };
  return { token: body.idToken, uid: body.localId };
};

/** Whether a file is in the Storage emulator (read as an admin). */
const stored = async (path: string) => {
  const res = await fetch(`http://127.0.0.1:9199/v0/b/${BUCKET}/o/${encodeURIComponent(path)}`, { headers: { Authorization: 'Bearer owner' } });
  return res.ok;
};

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const claim = (extra: Record<string, unknown> = {}) => ({ token: TOKEN, amount: 400_000, date: today(), method: 'transfer', ...extra });

/** The invoice once its public link exists, so claims can find it. */
const published = async (id: string, extra: Record<string, unknown> = {}) => {
  await write(invoicePath(id), invoice(extra));
  await eventually(() => read(`publicInvoices/${TOKEN}`));
};

beforeAll(async () => {
  env = await createTestEnv();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await write(`organizations/${ORG}`, { name: 'Studio', email: 'halo@studio.dev', ownerId: 'owner', plan: 'free' });
});

describe('submitPaymentClaim', () => {
  it('records a claim with its proof and counts it on the invoice', async () => {
    await published('c1');
    const res = await callable('submitPaymentClaim', claim({ payerName: 'Rina W', note: 'BCA', proof: { contentType: 'image/jpeg', contentBase64: JPEG } }));
    expect(res.error).toBeUndefined();
    const [c] = await list(`${invoicePath('c1')}/claims`);
    expect(c).toMatchObject({ id: res.result?.claimId, amount: 400_000, method: 'transfer', payerName: 'Rina W', note: 'BCA', status: 'pending' });
    expect(c.proofPath).toBe(`${invoicePath('c1')}/claims/${c.id}/bukti.jpg`);
    expect(await stored(String(c.proofPath))).toBe(true);
    expect(await read(invoicePath('c1'))).toMatchObject({ pendingClaims: 1 });
  });

  it('refuses bad links, closed invoices, too much, fake files and claims too close together', async () => {
    await published('c2');
    expect((await callable('submitPaymentClaim', claim({ token: 'nope' }))).error?.status).toBe('INVALID_ARGUMENT');
    expect((await callable('submitPaymentClaim', claim({ amount: 1_000_000 }))).error?.message).toBe('Jumlahnya melebihi sisa tagihan.');
    const html = Buffer.from('<html><script>alert(1)</script></html>').toString('base64');
    expect((await callable('submitPaymentClaim', claim({ proof: { contentType: 'image/jpeg', contentBase64: html } }))).error?.status).toBe(
      'INVALID_ARGUMENT'
    );
    expect((await callable('submitPaymentClaim', claim())).error).toBeUndefined();
    expect((await callable('submitPaymentClaim', claim())).error?.status).toBe('RESOURCE_EXHAUSTED');

    await update(invoicePath('c2'), { status: 'paid' });
    expect((await callable('submitPaymentClaim', claim())).error?.status).toBe('FAILED_PRECONDITION');
  });
});

describe('resolvePaymentClaim', () => {
  it('turns an accepted claim into a payment with its proof, and the invoice follows', async () => {
    const staff = await signUp(`s${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${staff.uid}`, { role: 'staff' });
    await published('r1');
    const { result } = await callable('submitPaymentClaim', claim({ payerName: 'Rina W', proof: { contentType: 'image/jpeg', contentBase64: JPEG } }));
    const claimId = String(result?.claimId);

    const res = await callable('resolvePaymentClaim', { orgId: ORG, invoiceId: 'r1', claimId, accept: true }, staff.token);
    expect(res.result).toMatchObject({ status: 'accepted' });
    const [payment] = await list(`${invoicePath('r1')}/payments`);
    expect(payment).toMatchObject({
      id: res.result?.paymentId,
      amount: 400_000,
      method: 'transfer',
      note: 'Konfirmasi pelanggan · a.n. Rina W',
      proofPath: `${invoicePath('r1')}/claims/${claimId}/bukti.jpg`,
      createdBy: staff.uid,
    });
    expect(await read(`${invoicePath('r1')}/claims/${claimId}`)).toMatchObject({ status: 'accepted', resolvedBy: staff.uid, paymentId: payment.id });
    await eventually(async () => {
      const inv = await read(invoicePath('r1'));
      return inv?.status === 'partially_paid' && inv.amountPaid === 400_000 && inv.pendingClaims === 0 ? inv : undefined;
    });

    expect((await callable('resolvePaymentClaim', { orgId: ORG, invoiceId: 'r1', claimId, accept: false }, staff.token)).error?.status).toBe(
      'FAILED_PRECONDITION'
    );
  });

  it('rejects for members who may edit, and refuses everyone else', async () => {
    const viewer = await signUp(`v${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${viewer.uid}`, { role: 'viewer' });
    const owner = await signUp(`o${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${owner.uid}`, { role: 'owner' });
    await published('r2');
    const claimId = String((await callable('submitPaymentClaim', claim())).result?.claimId);
    const request = { orgId: ORG, invoiceId: 'r2', claimId, accept: false };

    expect((await callable('resolvePaymentClaim', request)).error?.status).toBe('UNAUTHENTICATED');
    expect((await callable('resolvePaymentClaim', request, viewer.token)).error?.status).toBe('PERMISSION_DENIED');
    expect((await callable('resolvePaymentClaim', request, owner.token)).result).toEqual({ status: 'rejected' });
    expect(await list(`${invoicePath('r2')}/payments`)).toEqual([]);
    expect(await read(invoicePath('r2'))).toMatchObject({ status: 'sent', pendingClaims: 0 });
  });
});

describe('onClaimDeleted', () => {
  it('removes the proof of a claim deleted with its invoice', async () => {
    await published('d1');
    await callable('submitPaymentClaim', claim({ proof: { contentType: 'image/jpeg', contentBase64: JPEG } }));
    const [c] = await list(`${invoicePath('d1')}/claims`);
    expect(await stored(String(c.proofPath))).toBe(true);

    await remove(invoicePath('d1'));
    await eventually(async () => ((await list(`${invoicePath('d1')}/claims`)).length === 0 ? true : undefined));
    await eventually(async () => (!(await stored(String(c.proofPath))) ? true : undefined));
  });
});
