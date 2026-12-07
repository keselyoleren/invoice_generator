import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createStorageTestEnv } from './setup';

let env: RulesTestEnvironment;
const ORG = 'org1';
const proof = (paymentId = 'p1', name = 'bukti.jpg') => `organizations/${ORG}/invoices/inv1/payments/${paymentId}/${name}`;
const bytes = (n: number) => new Uint8Array(n);
const claimProof = `organizations/${ORG}/invoices/inv1/claims/c1/bukti.jpg`;
const storage = (uid?: string) => (uid ? env.authenticatedContext(uid).storage() : env.unauthenticatedContext().storage());

beforeAll(async () => {
  env = await createStorageTestEnv();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async ctx => {
    for (const [uid, role] of [['owner', 'owner'], ['staff', 'staff'], ['viewer', 'viewer']]) {
      await ctx.firestore().doc(`organizations/${ORG}/members/${uid}`).set({ role });
    }
    await ctx.storage().ref(proof('seed')).put(bytes(10), { contentType: 'image/png' });
    await ctx.storage().ref(claimProof).put(bytes(10), { contentType: 'image/jpeg' });
  });
});

describe('proofs of payment', () => {
  it('are uploaded by members who may edit invoices: images and PDFs up to 5 MB', async () => {
    await assertSucceeds(storage('staff').ref(proof('p1')).put(bytes(1000), { contentType: 'image/jpeg' }).then());
    await assertSucceeds(storage('owner').ref(proof('p2', 'bukti.pdf')).put(bytes(1000), { contentType: 'application/pdf' }).then());
    await assertFails(storage('viewer').ref(proof('p3')).put(bytes(1000), { contentType: 'image/jpeg' }).then());
    await assertFails(storage('stranger').ref(proof('p4')).put(bytes(1000), { contentType: 'image/jpeg' }).then());
    await assertFails(storage('owner').ref(proof('p5', 'x.html')).put(bytes(1000), { contentType: 'text/html' }).then());
    await assertFails(storage('owner').ref(proof('p6')).put(bytes(5 * 1024 * 1024 + 1), { contentType: 'image/jpeg' }).then());
  });

  it('are read by members only, and never replaced or removed by the app', async () => {
    await assertSucceeds(storage('viewer').ref(proof('seed')).getDownloadURL());
    await assertFails(storage('stranger').ref(proof('seed')).getDownloadURL());
    await assertFails(storage().ref(proof('seed')).getDownloadURL());
    await assertFails(storage('owner').ref(proof('seed')).put(bytes(10), { contentType: 'image/png' }).then());
    await assertFails(storage('owner').ref(proof('seed')).delete());
  });

  it('nothing else is open', async () => {
    await assertFails(storage('owner').ref('logo.png').put(bytes(10), { contentType: 'image/png' }).then());
    await assertFails(storage('owner').ref(`organizations/${ORG}/x.png`).put(bytes(10), { contentType: 'image/png' }).then());
  });
});

describe('proofs sent by customers ("Saya sudah bayar")', () => {
  it('are read by members only and written only by the server', async () => {
    await assertSucceeds(storage('viewer').ref(claimProof).getDownloadURL());
    await assertFails(storage('stranger').ref(claimProof).getDownloadURL());
    await assertFails(storage().ref(claimProof).getDownloadURL());
    await assertFails(storage().ref(`organizations/${ORG}/invoices/inv1/claims/c2/bukti.jpg`).put(bytes(10), { contentType: 'image/jpeg' }).then());
    await assertFails(storage('owner').ref(`organizations/${ORG}/invoices/inv1/claims/c3/bukti.jpg`).put(bytes(10), { contentType: 'image/jpeg' }).then());
    await assertFails(storage('owner').ref(claimProof).delete());
  });
});
