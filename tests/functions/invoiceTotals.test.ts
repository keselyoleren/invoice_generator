import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv, eventually } from '../emulator/setup';

// Runs against the Firestore and Functions emulators (npm run test:functions):
// the trigger recomputeInvoiceTotals in functions/src/index.ts writes the totals.

let env: RulesTestEnvironment;
const ORG = 'orgT';
const path = (id: string) => `organizations/${ORG}/invoices/${id}`;

const invoice = (extra: Record<string, unknown> = {}) => ({
  invoiceNumber: 'INV-1',
  date: '2026-12-04',
  dueDate: '2026-12-18',
  customer: { name: 'C', email: '', address: '' },
  business: { name: 'B', email: '', address: '' },
  items: [
    { id: 'a', description: 'Desain', quantity: 2, price: 500_000, tax: 11 },
    { id: 'b', description: 'Cetak', quantity: 1, price: 250_000 },
  ],
  status: 'sent',
  currency: 'idr',
  language: 'id',
  createdAt: 't',
  createdBy: 'staff',
  ...extra,
});

const staff = () => env.authenticatedContext('staff').firestore();

/** The stored document once its `total` equals `expected`. */
const storedWithTotal = (id: string, expected: number) =>
  eventually(async () => {
    let data: Record<string, unknown> | undefined;
    await env.withSecurityRulesDisabled(async ctx => {
      data = (await ctx.firestore().doc(path(id)).get()).data();
    });
    return data?.total === expected ? data : undefined;
  });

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
    await f.doc(`organizations/${ORG}`).set({ name: 'T', ownerId: 'owner', plan: 'free' });
    await f.doc(`organizations/${ORG}/members/staff`).set({ role: 'staff' });
  });
});

describe('recomputeInvoiceTotals', () => {
  it('stores the totals of a new invoice', async () => {
    await staff().doc(path('n1')).set(invoice());
    const stored = await storedWithTotal('n1', 1_360_000);
    expect(stored).toMatchObject({ subtotal: 1_250_000, taxTotal: 110_000, balanceDue: 1_360_000, downPaymentAmount: 0 });
  });

  it('recomputes the totals when the items change', async () => {
    await staff().doc(path('n2')).set(invoice());
    await storedWithTotal('n2', 1_360_000);
    await staff().doc(path('n2')).update({ items: [{ id: 'a', description: 'x', quantity: 1, price: 1000 }] });
    expect(await storedWithTotal('n2', 1000)).toMatchObject({ subtotal: 1000, balanceDue: 1000 });
  });

  it('clamps a down payment the app sent', async () => {
    await staff().doc(path('n3')).set(invoice({ status: 'partially_paid', downPaymentMode: 'amount', downPaymentAmount: 99_999_999, downPaymentPercentage: 5 }));
    // The trigger writes all computed fields in one update.
    expect(await storedWithTotal('n3', 1_360_000)).toMatchObject({ downPaymentAmount: 1_360_000, downPaymentPercentage: 100, balanceDue: 0 });
  });

  it('never keeps a fake total, even one written past the rules', async () => {
    // The app cannot send a total at all...
    await assertFails(staff().doc(path('n4')).set(invoice({ total: 1 })));
    // ...and one written without the rules (e.g. an older version) is corrected.
    await env.withSecurityRulesDisabled(async ctx => {
      await ctx.firestore().doc(path('n4')).set(invoice({ subtotal: 1, taxTotal: 0, total: 1, balanceDue: 0 }));
    });
    expect(await storedWithTotal('n4', 1_360_000)).toMatchObject({ subtotal: 1_250_000, balanceDue: 1_360_000 });
  });

  it('rewrites a status name of an earlier version to its code (F2-08)', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await ctx.firestore().doc(path('n5')).set(invoice({ status: 'Dp', downPaymentMode: 'percentage', downPaymentPercentage: 25 }));
    });
    expect(await storedWithTotal('n5', 1_360_000)).toMatchObject({ status: 'partially_paid', downPaymentAmount: 340_000, balanceDue: 1_020_000 });
  });
});
