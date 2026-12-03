import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { createTestEnv } from './setup';

let env: RulesTestEnvironment;

const ORG = 'org1';
const org = { name: 'Klei Mate', plan: 'free', ownerId: 'owner', createdAt: 't', updatedAt: 't' };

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
    await f.doc(`organizations/${ORG}/invoices/inv1`).set({ createdBy: 'staff', total: 100 });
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
  const inv = (createdBy: string) => ({ createdBy, total: 1 });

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
    await assertSucceeds(db('staff').doc(`organizations/${ORG}/invoices/inv1`).update({ total: 2 }));
    await assertFails(db('staff').doc(`organizations/${ORG}/invoices/inv1`).update({ createdBy: 'owner' }));
    await assertFails(db('viewer').doc(`organizations/${ORG}/invoices/inv1`).update({ total: 3 }));
  });

  it('can be deleted by owner and admin only', async () => {
    await assertFails(db('staff').doc(`organizations/${ORG}/invoices/inv1`).delete());
    await assertFails(db('viewer').doc(`organizations/${ORG}/invoices/inv1`).delete());
    await assertSucceeds(db('admin').doc(`organizations/${ORG}/invoices/inv1`).delete());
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

describe('legacy invoices (transition)', () => {
  it('keep the old per-user rules so older app versions still work', async () => {
    await assertSucceeds(db('owner').doc('invoices/legacy1').get());
    await assertSucceeds(db('owner').collection('invoices').where('userId', '==', 'owner').get());
    await assertSucceeds(db('owner').doc('invoices/legacy1').update({ total: 6 }));
    await assertSucceeds(db('owner').collection('invoices').add({ userId: 'owner' }));
    await assertSucceeds(db('owner').doc('invoices/legacy1').delete());
  });

  it('are closed to everyone else', async () => {
    await assertFails(db('staff').doc('invoices/legacy1').get());
    await assertFails(db('staff').collection('invoices').add({ userId: 'owner' }));
    await assertFails(db('staff').doc('invoices/legacy1').update({ total: 7 }));
    await assertFails(db('owner').doc('invoices/legacy1').update({ userId: 'staff' }));
    await assertFails(db().doc('invoices/legacy1').get());
  });
});

describe('everything else', () => {
  it('is closed', async () => {
    await assertFails(db('owner').doc('secrets/x').get());
    await assertFails(db('owner').doc('secrets/x').set({ a: 1 }));
  });
});
