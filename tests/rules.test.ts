// Needs the emulators: npm run test:rules
import { readFileSync } from 'node:fs';

import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';
import { afterAll, beforeAll, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const as = (email: string, verified = true) => env.authenticatedContext(email, { email, email_verified: verified });
const jpg = { contentType: 'image/jpeg' };

const ROLES = ['owner', 'coowner', 'manager', 'staff', 'blocked'];

beforeAll(async () => {
  env = await initializeTestEnvironment({
    // Storage rules look up staff in the project the emulators were started with.
    projectId: process.env.GCLOUD_PROJECT ?? 'demo-illam',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const role of ROLES) await setDoc(doc(db, `members/${role}@x.com`), { role });
    await setDoc(doc(db, 'members/owner2@x.com'), { role: 'owner' });
    await setDoc(doc(db, 'tenants/t1'), { name: 'Arun', rent: 6000 });
    await setDoc(doc(db, 'rooms/r1'), { number: '101', defaultRent: 6000 });
    await setDoc(doc(db, 'settings/app'), { ebRate: 8 });
    await setDoc(doc(db, 'settings/public'), { propertyName: 'SP' });
    await setDoc(doc(db, 'contacts/t1'), { name: 'Arun' });
    await setDoc(doc(db, 'places/r1'), { number: '101' });
    for (const p of ['tenants/t1/id', 'photos/t1/face']) await uploadBytes(ref(c.storage(), p), new Uint8Array([1]), jpg);
  });
});
afterAll(() => env?.cleanup());

const MONEY = ['rooms', 'tenants', 'payments', 'expenses', 'readings'];
const SHARED = ['contacts', 'places'];

describe('people with no role, or whose access was removed', () => {
  it('cannot read or write anything', async () => {
    const outsiders = [as('stranger@gmail.com'), as('blocked@x.com'), as('owner@x.com', false), env.unauthenticatedContext()];
    await Promise.all(outsiders.map(async (who) => {
      const db = who.firestore();
      for (const c of [...MONEY, ...SHARED, 'settings', 'members']) {
        await assertFails(getDocs(collection(db, c)));
        await assertFails(setDoc(doc(db, c, 'x'), { amount: 1, rent: 1, role: 'owner' }));
      }
      for (const d of ['settings/app', 'settings/public', 'members/owner@x.com']) await assertFails(getDoc(doc(db, d)));
      for (const p of ['tenants/t1/id', 'photos/t1/face']) await assertFails(getBytes(ref(who.storage(), p)));
    }));
  });
});

describe('joining', () => {
  const me = (email: string) => doc(as(email).firestore(), `members/${email}`);
  it('is open to anyone, but only as staff and only as themselves', async () => {
    for (const role of ['owner', 'coowner', 'manager', 'blocked']) await assertFails(setDoc(me('new@gmail.com'), { role }));
    await assertFails(setDoc(me('new@gmail.com'), { role: 'staff', admin: true }));
    await assertFails(setDoc(doc(as('new@gmail.com').firestore(), 'members/friend@gmail.com'), { role: 'staff' }));
    await assertFails(setDoc(doc(as('new@gmail.com', false).firestore(), 'members/new@gmail.com'), { role: 'staff' }));
    await assertSucceeds(setDoc(me('new@gmail.com'), { role: 'staff', name: 'New' }));
    await assertFails(updateDoc(me('new@gmail.com'), { role: 'manager' }));
  });
  it('does not work again after being removed', async () => {
    await assertFails(setDoc(me('blocked@x.com'), { role: 'staff' }));
    await assertFails(deleteDoc(me('blocked@x.com')));
  });
});

describe('staff', () => {
  it('read contacts and rooms, never money, settings or ID proofs', async () => {
    const who = as('Staff@X.com');
    const db = who.firestore();
    for (const c of SHARED) {
      await assertSucceeds(getDocs(collection(db, c)));
      await assertFails(setDoc(doc(db, c, 'x'), { name: 'x' }));
    }
    await assertSucceeds(getDoc(doc(db, 'settings/public')));
    await assertSucceeds(getBytes(ref(who.storage(), 'photos/t1/face')));
    for (const c of [...MONEY, 'members']) await assertFails(getDocs(collection(db, c)));
    for (const d of ['tenants/t1', 'rooms/r1', 'settings/app']) await assertFails(getDoc(doc(db, d)));
    await assertFails(setDoc(doc(db, 'payments/p'), { amount: 1 }));
    await assertFails(getBytes(ref(who.storage(), 'tenants/t1/id')));
    await assertFails(uploadBytes(ref(who.storage(), 'photos/t1/x'), new Uint8Array([1]), jpg));
  });
});

describe('managers', () => {
  it('run the day to day', async () => {
    const db = as('manager@x.com').firestore();
    for (const c of [...MONEY, ...SHARED]) await assertSucceeds(getDocs(collection(db, c)));
    await assertSucceeds(setDoc(doc(db, 'payments/p1'), { amount: 6000 }));
    await assertFails(setDoc(doc(db, 'payments/p1'), { amount: 1 }));
    await assertFails(setDoc(doc(db, 'payments/p2'), { amount: -5 }));
    await assertSucceeds(setDoc(doc(db, 'contacts/t1'), { name: 'Arun K' }));
    await assertSucceeds(setDoc(doc(db, 'settings/public'), { propertyName: 'SP' }));
  });
  it('cannot change roles or settings, or delete people', async () => {
    const db = as('manager@x.com').firestore();
    await assertFails(setDoc(doc(db, 'members/manager@x.com'), { role: 'owner' }));
    await assertFails(setDoc(doc(db, 'members/friend@x.com'), { role: 'staff' }));
    await assertFails(setDoc(doc(db, 'members/staff@x.com'), { role: 'manager' }));
    await assertFails(setDoc(doc(db, 'settings/app'), { ebRate: 1 }));
    await assertFails(deleteDoc(doc(db, 'tenants/t1')));
    await assertFails(deleteDoc(doc(db, 'rooms/r1')));
  });
});

describe('co-owners', () => {
  it('change settings and roles, but never an owner or themselves', async () => {
    const db = as('coowner@x.com').firestore();
    await assertSucceeds(setDoc(doc(db, 'settings/app'), { ebRate: 9 }));
    await assertSucceeds(getDocs(collection(db, 'members')));
    await assertSucceeds(setDoc(doc(db, 'members/c1@x.com'), { role: 'staff' }));
    for (const role of ['manager', 'coowner', 'blocked', 'staff']) await assertSucceeds(updateDoc(doc(db, 'members/c1@x.com'), { role }));
    await assertFails(updateDoc(doc(db, 'members/c1@x.com'), { role: 'owner' }));
    await assertFails(setDoc(doc(db, 'members/c2@x.com'), { role: 'owner' }));
    for (const role of ['blocked', 'staff', 'owner']) await assertFails(updateDoc(doc(db, 'members/owner@x.com'), { role }));
    await assertFails(deleteDoc(doc(db, 'members/owner@x.com')));
    await assertFails(updateDoc(doc(db, 'members/coowner@x.com'), { role: 'owner' }));
  });
});

describe('owners', () => {
  it('change anyone but themselves', async () => {
    const db = as('owner@x.com').firestore();
    for (const role of ['blocked', 'coowner', 'owner']) await assertSucceeds(updateDoc(doc(db, 'members/owner2@x.com'), { role }));
    await assertFails(updateDoc(doc(db, 'members/owner2@x.com'), { role: 'god' }));
    await assertFails(updateDoc(doc(db, 'members/owner@x.com'), { role: 'manager' }));
    await assertFails(deleteDoc(doc(db, 'members/owner@x.com')));
    await assertSucceeds(setDoc(doc(db, 'settings/app'), { ebRate: 9 }));
  });
});

describe('files', () => {
  const bytes = new Uint8Array([1, 2, 3]);
  it('must be small images or PDFs in the right folder', async () => {
    const mine = as('manager@x.com').storage();
    await assertSucceeds(uploadBytes(ref(mine, 'tenants/t1/a'), bytes, { contentType: 'application/pdf' }));
    await assertSucceeds(deleteObject(ref(mine, 'tenants/t1/a')));
    await assertSucceeds(uploadBytes(ref(mine, 'photos/t1/a'), bytes, jpg));
    await assertFails(uploadBytes(ref(mine, 'photos/t1/b'), bytes, { contentType: 'application/pdf' }));
    await assertFails(uploadBytes(ref(mine, 'tenants/t1/c'), bytes, { contentType: 'text/html' }));
    await assertFails(uploadBytes(ref(mine, 'elsewhere/c'), bytes, jpg));
    await assertFails(uploadBytes(ref(mine, 'tenants/t1/big'), new Uint8Array(5 * 1024 * 1024), jpg));
  });
});
