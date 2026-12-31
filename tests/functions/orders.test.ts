import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv, eventually, PROJECT_ID } from '../emulator/setup';

// Runs against the Firestore and Functions emulators (npm run test:functions):
// createOrderInvoice in functions/src/orders.ts, set up by functions/.env.demo-invoice.

let env: RulesTestEnvironment;
const ORG = 'orgOrders';
const KEY = 'emulator-only-order-key-0123456789abcdef';

const list = async (name: string) => {
  let docs: (Record<string, unknown> & { id: string })[] = [];
  await env.withSecurityRulesDisabled(async ctx => {
    docs = (await ctx.firestore().collection(`organizations/${ORG}/${name}`).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  });
  return docs;
};
const write = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).set(data));

const send = async (body: unknown, key: string | null = KEY, method = 'POST') => {
  const res = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/us-west2/createOrderInvoice`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key === null ? {} : { 'X-Tagihin-Key': key }) },
    ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: (await res.json()) as { created?: boolean; invoiceNumber?: string; invoiceId?: string; error?: string } };
};

const order = (n: number, extra: Record<string, unknown> = {}) => ({
  orderId: `order-for-testing-${n}`,
  date: '2026-12-31',
  customer: { name: 'Rina Sari', phone: '08110000001', address: 'Jakarta Selatan' },
  items: [
    { product: 'Keychain Bigbang - Daesung (80k)', quantity: 1 },
    { product: 'Mini Hippers Daessong (25k)', quantity: 2 },
  ],
  ...extra,
});

beforeAll(async () => {
  env = await createTestEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await write(`organizations/${ORG}`, {
    name: 'Klei Mate',
    ownerId: 'owner',
    plan: 'free',
    bankAccounts: [{ bank: 'BCA', accountNumber: '123', accountName: 'Klei Mate' }],
    defaults: { currency: 'idr', language: 'id', notes: 'Terima kasih', terms: '', dueDays: 3 },
    numbering: { format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' },
  });
});

describe('createOrderInvoice', () => {
  it('makes a draft with customer, number and totals', async () => {
    const res = await send(order(1));
    expect(res).toMatchObject({ status: 201, body: { created: true, invoiceNumber: 'INV/2026/12/0001' } });
    const [customer] = await list('customers');
    expect(customer).toMatchObject({ name: 'Rina Sari', nameKey: 'rina sari', phone: '08110000001', createdBy: 'owner' });
    const invoice = await eventually(async () => (await list('invoices')).find(i => i.total !== undefined));
    expect(invoice).toMatchObject({
      id: res.body.invoiceId,
      status: 'draft',
      dueDate: '2027-01-03',
      customerId: customer.id,
      total: 130_000,
      createdBy: 'owner',
      business: { name: 'Klei Mate', bankAccounts: [{ bank: 'BCA' }] },
    });
  });

  it('makes one invoice when an order is sent again, also at the same time', async () => {
    const results = await Promise.all([send(order(1)), send(order(1)), send(order(1))]);
    expect(results.filter(r => r.body.created)).toHaveLength(1);
    expect(new Set(results.map(r => r.body.invoiceNumber))).toEqual(new Set(['INV/2026/12/0001']));
    expect(await list('invoices')).toHaveLength(1);
    expect(await list('customers')).toHaveLength(1);
  });

  it('continues the sequence of the app and skips numbers in use', async () => {
    await write(`organizations/${ORG}/counters/invoice-2026-12`, { seq: 4, updatedAt: 't' });
    await write(`organizations/${ORG}/invoices/typed`, { invoiceNumber: 'INV/2026/12/0005', status: 'draft', items: [] });
    expect((await send(order(1))).body.invoiceNumber).toBe('INV/2026/12/0006');
    expect((await send(order(2))).body.invoiceNumber).toBe('INV/2026/12/0007');
    expect((await list('counters')).find(c => c.id === 'invoice-2026-12')).toMatchObject({ seq: 7 });
  });

  it('uses a known customer, but not a namesake with another number', async () => {
    await send(order(1));
    await send(order(2, { customer: { name: 'rina sari', phone: '+62 811-0000-001', address: '' } }));
    expect(await list('customers')).toHaveLength(1);
    await send(order(3, { customer: { name: 'Rina Sari', phone: '08990000009', address: '' } }));
    expect(await list('customers')).toHaveLength(2);
  });

  it('refuses a wrong key and orders it cannot read, and stores nothing', async () => {
    expect((await send(order(1), 'salah')).status).toBe(401);
    expect((await send(order(1), null)).status).toBe(401);
    expect((await send(null, KEY, 'GET')).status).toBe(405);
    const res = await send(order(1, { items: [{ product: 'Keychain Zoa', quantity: 1 }] }));
    expect(res).toMatchObject({ status: 400, body: { error: expect.stringContaining('Harga tidak terbaca') } });
    expect(await list('invoices')).toHaveLength(0);
    expect(await list('counters')).toHaveLength(0);
  });
});
