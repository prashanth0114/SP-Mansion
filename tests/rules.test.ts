// Needs the emulators: npm run test:rules
import { readFileSync } from 'node:fs';

import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';
import { afterAll, beforeAll, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const as = (email: string, verified = true) => env.authenticatedContext(email, { email, email_verified: verified });
const jpg = { contentType: 'image/jpeg' };

beforeAll(async () => {
  env = await initializeTestEnvironment({
    // Storage rules look up staff in the project the emulators were started with.
    projectId: process.env.GCLOUD_PROJECT ?? 'demo-illam',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'members/owner@x.com'), { role: 'owner' });
    await setDoc(doc(c.firestore(), 'members/staff@x.com'), { role: 'manager' });
    await setDoc(doc(c.firestore(), 'tenants/t1'), { name: 'Arun', rent: 6000 });
    await setDoc(doc(c.firestore(), 'rooms/r1'), { number: '101' });
  });
});
afterAll(() => env?.cleanup());

const COLLECTIONS = ['rooms', 'tenants', 'payments', 'expenses', 'readings', 'settings', 'members'];

describe('people who are not staff', () => {
  it('cannot read or write anything', async () => {
    const outsiders = [as('stranger@gmail.com'), as('owner@x.com', false), env.unauthenticatedContext()];
    for (const who of outsiders) {
      for (const c of COLLECTIONS) {
        await assertFails(getDocs(collection(who.firestore(), c)));
        await assertFails(setDoc(doc(who.firestore(), c, 'x'), { amount: 1, rent: 1, role: 'owner' }));
      }
    }
  });
  it('cannot add themselves to staff', async () => {
    await assertFails(setDoc(doc(as('stranger@gmail.com').firestore(), 'members/stranger@gmail.com'), { role: 'owner' }));
  });
  it('can check only their own entry', async () => {
    const db = as('stranger@gmail.com').firestore();
    await assertSucceeds(getDoc(doc(db, 'members/stranger@gmail.com')));
    await assertFails(getDoc(doc(db, 'members/owner@x.com')));
  });
});

describe('managers', () => {
  it('run the day to day', async () => {
    const db = as('Staff@X.com').firestore();
    for (const c of ['rooms', 'tenants', 'payments', 'expenses', 'readings']) await assertSucceeds(getDocs(collection(db, c)));
    await assertSucceeds(setDoc(doc(db, 'payments/p1'), { amount: 6000 }));
    await assertFails(setDoc(doc(db, 'payments/p1'), { amount: 1 }));
    await assertFails(setDoc(doc(db, 'payments/p2'), { amount: -5 }));
  });
  it('cannot promote themselves, change settings or delete people', async () => {
    const db = as('staff@x.com').firestore();
    await assertFails(setDoc(doc(db, 'members/staff@x.com'), { role: 'owner' }));
    await assertFails(setDoc(doc(db, 'members/friend@x.com'), { role: 'manager' }));
    await assertFails(setDoc(doc(db, 'settings/app'), { ebRate: 1 }));
    await assertFails(deleteDoc(doc(db, 'tenants/t1')));
    await assertFails(deleteDoc(doc(db, 'rooms/r1')));
  });
});

describe('owners', () => {
  it('manage staff but cannot lock themselves out', async () => {
    const db = as('owner@x.com').firestore();
    await assertSucceeds(setDoc(doc(db, 'members/new@x.com'), { role: 'manager' }));
    await assertSucceeds(getDocs(collection(db, 'members')));
    await assertSucceeds(deleteDoc(doc(db, 'members/new@x.com')));
    await assertFails(setDoc(doc(db, 'members/new@x.com'), { role: 'god' }));
    await assertFails(deleteDoc(doc(db, 'members/owner@x.com')));
    await assertFails(setDoc(doc(db, 'members/owner@x.com'), { role: 'manager' }));
    await assertSucceeds(setDoc(doc(db, 'settings/app'), { ebRate: 9 }));
  });
});

describe('ID proofs', () => {
  const bytes = new Uint8Array([1, 2, 3]);
  it('are for staff only', async () => {
    const mine = as('staff@x.com').storage();
    await assertSucceeds(uploadBytes(ref(mine, 'tenants/t1/a'), bytes, jpg));
    await assertSucceeds(getBytes(ref(mine, 'tenants/t1/a')));
    for (const who of [as('stranger@gmail.com'), env.unauthenticatedContext()]) {
      await assertFails(getBytes(ref(who.storage(), 'tenants/t1/a')));
      await assertFails(uploadBytes(ref(who.storage(), 'tenants/t1/b'), bytes, jpg));
    }
    await assertSucceeds(deleteObject(ref(mine, 'tenants/t1/a')));
  });
  it('must be images or PDFs in a tenant folder', async () => {
    const mine = as('staff@x.com').storage();
    await assertFails(uploadBytes(ref(mine, 'tenants/t1/c'), bytes, { contentType: 'text/html' }));
    await assertFails(uploadBytes(ref(mine, 'elsewhere/c'), bytes, jpg));
    await assertFails(uploadBytes(ref(mine, 'tenants/t1/big'), new Uint8Array(5 * 1024 * 1024), jpg));
  });
});
