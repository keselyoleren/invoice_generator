import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv, eventually } from '../emulator/setup';

// Runs against the Firestore and Functions emulators (npm run test:functions):
// onPaymentWritten and recomputeInvoiceTotals in functions/src (F5-05).

let env: RulesTestEnvironment;
const ORG = 'orgP';
const invoicePath = (id: string) => `organizations/${ORG}/invoices/${id}`;
const paymentPath = (id: string, pid: string) => `${invoicePath(id)}/payments/${pid}`;

const invoice = (extra: Record<string, unknown> = {}) => ({
  invoiceNumber: 'INV-P',
  date: '2026-12-01',
  dueDate: '2026-12-15',
  customer: { name: 'Rina', email: '', address: '' },
  business: { name: 'Studio', email: '', address: '' },
  items: [{ id: 'a', description: 'Desain', quantity: 1, price: 900 }],
  status: 'sent',
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  createdBy: 'owner',
  ...extra,
});
const payment = (amount: number, extra: Record<string, unknown> = {}) => ({
  amount,
  date: '2026-12-04',
  method: 'transfer',
  source: 'manual',
  createdAt: 't',
  createdBy: 'owner',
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
const write = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).set(data));
const remove = (path: string) => env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).delete());
const payments = async (id: string) => {
  let list: Record<string, unknown>[] = [];
  await env.withSecurityRulesDisabled(async ctx => {
    list = (await ctx.firestore().collection(`${invoicePath(id)}/payments`).get()).docs.map(d => d.data());
  });
  return list;
};

/** Waits until the invoice matches `expected`. */
const settles = (id: string, expected: Record<string, unknown>) =>
  eventually(async () => {
    const inv = await read(invoicePath(id));
    return inv && Object.entries(expected).every(([k, v]) => inv[k] === v) ? inv : undefined;
  });

beforeAll(async () => {
  env = await createTestEnv();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

describe('onPaymentWritten', () => {
  it('agrees with a payment the app has already counted', async () => {
    // As src/services/invoices.ts writes them: the payment and the invoice in one go.
    await write(invoicePath('app'), invoice());
    await settles('app', { total: 900, balanceDue: 900 });
    await env.withSecurityRulesDisabled(async ctx => {
      const f = ctx.firestore();
      const batch = f.batch();
      batch.set(f.doc(paymentPath('app', 'p1')), payment(300));
      batch.update(f.doc(invoicePath('app')), { amountPaid: 300, status: 'partially_paid' });
      await batch.commit();
    });
    await settles('app', { amountPaid: 300, balanceDue: 600, status: 'partially_paid' });
    await write(paymentPath('app', 'p2'), payment(100));
    await settles('app', { amountPaid: 400, balanceDue: 500, status: 'partially_paid' });
    expect(await payments('app')).toHaveLength(2);
  });

  it('follows three instalments from sent to partially paid to paid', async () => {
    await write(invoicePath('i1'), invoice());
    await settles('i1', { total: 900, balanceDue: 900, status: 'sent' });

    await write(paymentPath('i1', 'p1'), payment(300));
    await settles('i1', { amountPaid: 300, balanceDue: 600, status: 'partially_paid' });

    await write(paymentPath('i1', 'p2'), payment(300));
    await settles('i1', { amountPaid: 600, balanceDue: 300, status: 'partially_paid' });

    await write(paymentPath('i1', 'p3'), payment(300));
    await settles('i1', { amountPaid: 900, balanceDue: 0, status: 'paid' });
  });

  it('goes back when payments are removed or the total grows', async () => {
    await write(invoicePath('i2'), invoice());
    await write(paymentPath('i2', 'p1'), payment(900));
    await settles('i2', { amountPaid: 900, status: 'paid' });

    // A new item: what was paid no longer covers the total.
    await env.withSecurityRulesDisabled(ctx =>
      ctx.firestore().doc(invoicePath('i2')).update({ items: [...invoice().items, { id: 'b', description: 'Cetak', quantity: 1, price: 100 }] })
    );
    await settles('i2', { total: 1000, balanceDue: 100, status: 'partially_paid' });

    await remove(paymentPath('i2', 'p1'));
    await settles('i2', { amountPaid: 0, balanceDue: 1000, status: 'sent' });
  });

  it('turns a down payment of an earlier version into a payment, counted once', async () => {
    await write(
      invoicePath('i3'),
      invoice({ status: 'partially_paid', downPaymentMode: 'percentage', downPaymentPercentage: 50, downPaymentAmount: 450 })
    );
    await settles('i3', { balanceDue: 450, status: 'partially_paid' });

    await write(paymentPath('i3', 'p1'), payment(450));
    await settles('i3', { amountPaid: 900, balanceDue: 0, status: 'paid', downPaymentAmount: 0 });
    const list = await payments('i3');
    expect(list).toHaveLength(2);
    expect(list.find(p => p.source === 'down_payment')).toMatchObject({ amount: 450, date: '2026-12-01', method: 'other' });
  });

  it('leaves a void invoice void', async () => {
    await write(invoicePath('i4'), invoice({ status: 'void' }));
    await write(paymentPath('i4', 'p1'), payment(900));
    await settles('i4', { amountPaid: 900, balanceDue: 0 });
    expect((await read(invoicePath('i4')))?.status).toBe('void');
  });
});
