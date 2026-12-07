import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv, eventually, PROJECT_ID } from '../emulator/setup';

// Runs against the Auth, Firestore and Functions emulators (npm run test:functions):
// syncPublicInvoice, recordInvoiceView and sendInvoiceEmail in functions/src.

let env: RulesTestEnvironment;
const ORG = 'orgS';
const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
const TOKEN2 = 'Zz3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
const invoicePath = (id: string) => `organizations/${ORG}/invoices/${id}`;

const invoice = (extra: Record<string, unknown> = {}) => ({
  invoiceNumber: 'INV-1',
  date: '2026-12-04',
  dueDate: '2026-12-18',
  customer: { name: 'Rina', email: 'rina@test.dev', address: '' },
  business: { name: 'Studio', email: 'halo@studio.dev', address: '', logo: `asset:${ORG}/logo1` },
  items: [{ id: 'a', description: 'Desain', quantity: 1, price: 1000 }],
  status: 'sent',
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  createdBy: 'secret-uid',
  customerId: 'c1',
  ...extra,
});

/** Reads a document past the rules; undefined when missing. */
const read = async (path: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async ctx => {
    const snap = await ctx.firestore().doc(path).get();
    data = snap.exists ? snap.data() : undefined;
  });
  return data;
};
const write = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).set(data));
const update = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).update(data));

const callable = async (name: string, data: unknown, idToken?: string) => {
  const res = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/us-west2/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ data }),
  });
  return (await res.json()) as { result?: Record<string, unknown>; error?: { status: string; message: string } };
};

/** A signed-in user on the Auth emulator. */
const signUp = async (email: string) => {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123', returnSecureToken: true }),
  });
  const body = (await res.json()) as { idToken: string; localId: string };
  return { token: body.idToken, uid: body.localId };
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
  await write(`organizations/${ORG}/assets/logo1`, { kind: 'logo', dataUrl: 'data:image/png;base64,AAAA', contentType: 'image/png' });
  await write(`organizations/${ORG}/assets/qris1`, { kind: 'qris', dataUrl: 'data:image/png;base64,QQQQ', contentType: 'image/png' });
  await write(`organizations/${ORG}/assets/sig1`, { kind: 'signature', dataUrl: 'data:image/png;base64,SSSS', contentType: 'image/png' });
  await write(`organizations/${ORG}/assets/cap1`, { kind: 'stamp', dataUrl: 'data:image/png;base64,CCCC', contentType: 'image/png' });
});

describe('syncPublicInvoice', () => {
  it('publishes only public fields, with the logo readable, once the totals are in', async () => {
    await write(invoicePath('p1'), invoice({ publicToken: TOKEN }));
    const pub = await eventually(() => read(`publicInvoices/${TOKEN}`));
    expect(pub).toMatchObject({ orgId: ORG, invoiceId: 'p1' });
    const data = pub.invoice as Record<string, unknown>;
    expect(data).toMatchObject({ invoiceNumber: 'INV-1', total: 1000, balanceDue: 1000 });
    expect((data.business as Record<string, unknown>).logo).toBe('data:image/png;base64,AAAA');
    expect(data).not.toHaveProperty('createdBy');
    expect(data).not.toHaveProperty('customerId');
    expect(data).not.toHaveProperty('publicToken');
  });

  it('publishes the payment details with the QRIS image readable', async () => {
    const bankAccounts = [{ bank: 'BCA', accountNumber: '123', accountName: 'Studio' }];
    await write(
      invoicePath('q1'),
      invoice({ publicToken: TOKEN, business: { name: 'S', email: '', address: '', logo: '', qris: `asset:${ORG}/qris1`, bankAccounts } })
    );
    const pub = await eventually(() => read(`publicInvoices/${TOKEN}`));
    expect((pub.invoice as Record<string, unknown>).business).toMatchObject({ qris: 'data:image/png;base64,QQQQ', bankAccounts });
  });

  it('publishes the signature and company stamp readable (F4-03)', async () => {
    await write(
      invoicePath('s1'),
      invoice({
        publicToken: TOKEN,
        business: { name: 'S', email: '', address: '', logo: '', signature: `asset:${ORG}/sig1`, stamp: `asset:${ORG}/cap1`, signerName: 'Rina' },
      })
    );
    const pub = await eventually(() => read(`publicInvoices/${TOKEN}`));
    expect((pub.invoice as Record<string, unknown>).business).toMatchObject({
      signature: 'data:image/png;base64,SSSS',
      stamp: 'data:image/png;base64,CCCC',
      signerName: 'Rina',
    });
  });

  it('follows edits, moves to a new token and is removed when the link is turned off', async () => {
    await write(invoicePath('p2'), invoice({ publicToken: TOKEN }));
    await eventually(() => read(`publicInvoices/${TOKEN}`));
    await update(invoicePath('p2'), { notes: 'Transfer BCA' });
    await eventually(async () => ((await read(`publicInvoices/${TOKEN}`))?.invoice as { notes?: string } | undefined)?.notes === 'Transfer BCA' || undefined);

    await update(invoicePath('p2'), { publicToken: TOKEN2 });
    await eventually(() => read(`publicInvoices/${TOKEN2}`));
    await eventually(async () => ((await read(`publicInvoices/${TOKEN}`)) ? undefined : true));

    await env.withSecurityRulesDisabled(async ctx => {
      const { FieldValue } = await import('firebase/firestore').then(m => ({ FieldValue: m.deleteField }));
      await ctx.firestore().doc(invoicePath('p2')).update({ publicToken: FieldValue() });
    });
    await eventually(async () => ((await read(`publicInvoices/${TOKEN2}`)) ? undefined : true));
  });

  it('never takes over a token used by another invoice, nor another workspace logo', async () => {
    await write(`publicInvoices/${TOKEN}`, { orgId: 'other', invoiceId: 'x', invoice: { invoiceNumber: 'THEIRS' } });
    await write(invoicePath('p3'), invoice({ publicToken: TOKEN, business: { name: 'S', email: '', address: '', logo: 'asset:other/logo' } }));
    await write(invoicePath('p4'), invoice({ publicToken: TOKEN2, business: { name: 'S', email: '', address: '', logo: 'asset:other/logo' } }));
    const mine = await eventually(() => read(`publicInvoices/${TOKEN2}`));
    expect(((mine.invoice as Record<string, unknown>).business as Record<string, unknown>).logo).toBe('');
    expect(((await read(`publicInvoices/${TOKEN}`))?.invoice as Record<string, unknown>).invoiceNumber).toBe('THEIRS');
  });
});

describe('recordInvoiceView', () => {
  it('marks the invoice viewed by a visitor, once per window, and ignores members', async () => {
    await write(invoicePath('v1'), invoice({ publicToken: TOKEN }));
    await eventually(() => read(`publicInvoices/${TOKEN}`));

    expect((await callable('recordInvoiceView', { token: TOKEN })).result).toEqual({ recorded: true });
    const viewed = await read(invoicePath('v1'));
    expect(viewed).toMatchObject({ viewCount: 1 });
    expect(viewed?.viewedAt).toBe(viewed?.lastViewedAt);
    expect((await callable('recordInvoiceView', { token: TOKEN })).result).toEqual({ recorded: false });

    const member = await signUp(`m${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${member.uid}`, { role: 'staff' });
    await update(invoicePath('v1'), { lastViewedAt: '2000-01-01T00:00:00.000Z' });
    expect((await callable('recordInvoiceView', { token: TOKEN }, member.token)).result).toEqual({ recorded: false });
    expect((await callable('recordInvoiceView', { token: 'nope' })).error?.status).toBe('INVALID_ARGUMENT');
    expect((await callable('recordInvoiceView', { token: TOKEN2 })).error?.status).toBe('NOT_FOUND');
  });
});

describe('sendInvoiceEmail', () => {
  const request = (extra: Record<string, unknown> = {}) => ({
    orgId: ORG,
    invoiceId: 'e1',
    to: 'rina@test.dev',
    subject: 'Invoice INV-1',
    message: 'Halo Rina',
    link: `http://localhost:5173/i/${TOKEN}`,
    attachment: { filename: 'invoice-INV-1.pdf', contentBase64: 'JVBERi0xLjQK' },
    ...extra,
  });

  it('sends for staff (logged only on the emulator), logs it and marks a draft sent', async () => {
    const staff = await signUp(`s${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${staff.uid}`, { role: 'staff' });
    await write(invoicePath('e1'), invoice({ status: 'draft', publicToken: TOKEN }));

    const res = await callable('sendInvoiceEmail', request(), staff.token);
    expect(res.result).toEqual({ sent: true, simulated: true });
    expect(await read(invoicePath('e1'))).toMatchObject({ status: 'sent', sendCount: 1 });
    let log: Record<string, unknown>[] = [];
    await env.withSecurityRulesDisabled(async ctx => {
      log = (await ctx.firestore().collection(`${invoicePath('e1')}/deliveries`).get()).docs.map(d => d.data());
    });
    expect(log).toEqual([expect.objectContaining({ channel: 'email', to: 'rina@test.dev', status: 'sent', createdBy: staff.uid, simulated: true })]);
  });

  it('refuses strangers, viewers, bad addresses and cancelled invoices', async () => {
    const viewer = await signUp(`v${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${viewer.uid}`, { role: 'viewer' });
    const staff = await signUp(`t${Date.now()}@test.dev`);
    await write(`organizations/${ORG}/members/${staff.uid}`, { role: 'staff' });
    await write(invoicePath('e1'), invoice());

    expect((await callable('sendInvoiceEmail', request())).error?.status).toBe('UNAUTHENTICATED');
    expect((await callable('sendInvoiceEmail', request(), viewer.token)).error?.status).toBe('PERMISSION_DENIED');
    expect((await callable('sendInvoiceEmail', request({ to: 'a@b.c, d@e.f' }), staff.token)).error?.status).toBe('INVALID_ARGUMENT');
    await update(invoicePath('e1'), { status: 'void' });
    expect((await callable('sendInvoiceEmail', request(), staff.token)).error?.status).toBe('FAILED_PRECONDITION');
  });
});
