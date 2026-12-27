import {
  collection, doc, increment, runTransaction,
  type DocumentReference, type Transaction,
} from 'firebase/firestore';

import { db } from './firebase';
import { advanceChange, applyRent, reverseRent, splitBill } from './ledger';
import type { Expense, ISODate, Member, Payment, PayMethod, Reading, Room, Settings, StoredFile, Tenant, TenantDoc } from './types';

export const col = {
  rooms: collection(db, 'rooms'),
  tenants: collection(db, 'tenants'),
  payments: collection(db, 'payments'),
  expenses: collection(db, 'expenses'),
  readings: collection(db, 'readings'),
  members: collection(db, 'members'),
};
export const settingsRef = doc(db, 'settings', 'app');
export const memberRef = (email: string) => doc(db, 'members', email.toLowerCase());
export const newId = () => doc(col.tenants).id;

/**
 * Every write is a transaction. A plain write made offline would wait forever and could be
 * sent twice after a retry; a transaction fails instead, and nothing is left queued.
 */
const write = (fn: (tx: Transaction) => void) => runTransaction(db, async (tx) => fn(tx));
const set = (ref: DocumentReference, data: object) => write((tx) => tx.set(ref, data));
const remove = (ref: DocumentReference) => write((tx) => tx.delete(ref));

async function need<T>(tx: Transaction, ref: DocumentReference, what: string): Promise<T> {
  const snap = await tx.get(ref);
  if (!snap.exists()) throw new Error(`This ${what} no longer exists.`);
  return { id: snap.id, ...snap.data() } as T;
}

// Rooms

export type RoomInput = Omit<Room, 'id'>;

export const createRoom = (input: RoomInput) => set(doc(col.rooms), input);
export const updateRoom = (id: string, patch: Partial<RoomInput>) => write((tx) => tx.update(doc(col.rooms, id), patch));

export const deleteRoom = (id: string) => remove(doc(col.rooms, id));

// Tenants

export type TenantInput = Omit<
  Tenant,
  'id' | 'photo' | 'documents' | 'advanceHeld' | 'vacatedDate' | 'status' | 'rentCredit' | 'ebDue'
>;

/** Creates the tenant and, if the deposit was handed over, records it in the same step. */
export async function createTenant(
  id: string,
  input: TenantInput,
  files: { photo: StoredFile | null; documents: TenantDoc[] },
  deposit: { amount: number; method: PayMethod; roomNumber: string },
) {
  await runTransaction(db, async (tx) => {
    tx.set(doc(col.tenants, id), {
      ...input, ...files, advanceHeld: deposit.amount, vacatedDate: null, status: 'active', rentCredit: 0, ebDue: 0,
    });
    if (deposit.amount > 0) {
      tx.set(doc(col.payments), {
        tenantId: id, tenantName: input.name, roomNumber: deposit.roomNumber, type: 'advance',
        amount: deposit.amount, date: input.joinDate, method: deposit.method, note: '',
        monthsCovered: 0, creditChange: 0, createdAt: Date.now(),
      } satisfies Omit<Payment, 'id'>);
    }
  });
}

export const updateTenant = (id: string, patch: Partial<Omit<Tenant, 'id'>>) => write((tx) => tx.update(doc(col.tenants, id), patch));
export const deleteTenant = (id: string) => remove(doc(col.tenants, id));

/** Settles the deposit: what is refunded goes back, the remainder is kept as a deduction. */
export async function vacateTenant(
  tenantId: string,
  v: { date: ISODate; refund: number; method: PayMethod; note: string; roomNumber: string },
) {
  await runTransaction(db, async (tx) => {
    const ref = doc(col.tenants, tenantId);
    const t = await need<Tenant>(tx, ref, 'tenant');
    if (t.status !== 'active') throw new Error(`${t.name} has already vacated.`);
    if (v.refund > t.advanceHeld) throw new Error('The refund is more than the advance held.');
    const entry = (type: 'refund' | 'deduction', amount: number) => {
      if (amount <= 0) return;
      tx.set(doc(col.payments), {
        tenantId, tenantName: t.name, roomNumber: v.roomNumber, type, amount, date: v.date, method: v.method,
        note: v.note, monthsCovered: 0, creditChange: 0, createdAt: Date.now(),
      } satisfies Omit<Payment, 'id'>);
    };
    entry('refund', v.refund);
    entry('deduction', t.advanceHeld - v.refund);
    tx.update(ref, { status: 'vacated', vacatedDate: v.date, advanceHeld: 0 });
  });
}

// Payments

export type PaymentInput = Pick<Payment, 'tenantId' | 'roomNumber' | 'type' | 'amount' | 'date' | 'method' | 'note'>;

export async function addPayment(input: PaymentInput) {
  await runTransaction(db, async (tx) => {
    const ref = doc(col.tenants, input.tenantId);
    const t = await need<Tenant>(tx, ref, 'tenant');
    let monthsCovered = 0;
    let creditChange = 0;
    if (input.type === 'rent') {
      const change = applyRent(t, input.amount);
      ({ monthsCovered, creditChange } = change);
      tx.update(ref, { nextDue: change.nextDue, rentCredit: change.rentCredit });
    } else if (input.type === 'eb') {
      tx.update(ref, { ebDue: t.ebDue - input.amount });
    } else {
      const change = advanceChange(input.type, input.amount);
      if (change) tx.update(ref, { advanceHeld: t.advanceHeld + change });
    }
    tx.set(doc(col.payments), {
      ...input, tenantName: t.name, monthsCovered, creditChange, createdAt: Date.now(),
    } satisfies Omit<Payment, 'id'>);
  });
}

export async function deletePayment(id: string) {
  await runTransaction(db, async (tx) => {
    const payRef = doc(col.payments, id);
    const p = await need<Payment>(tx, payRef, 'payment');
    const ref = doc(col.tenants, p.tenantId);
    const snap = await tx.get(ref);
    if (snap.exists()) {
      const t = snap.data() as Tenant;
      if (p.type === 'rent') tx.update(ref, reverseRent(t, p));
      else if (p.type === 'eb') tx.update(ref, { ebDue: t.ebDue + p.amount });
      else tx.update(ref, { advanceHeld: t.advanceHeld - advanceChange(p.type, p.amount) });
    }
    tx.delete(payRef);
  });
}

// Electricity

export async function addReading(input: { roomId: string; date: ISODate; current: number; rate: number; tenantIds: string[] }) {
  await runTransaction(db, async (tx) => {
    const roomRef = doc(col.rooms, input.roomId);
    const room = await need<Room>(tx, roomRef, 'room');
    if (input.current < room.lastReading) throw new Error(`The last reading was ${room.lastReading}. Enter that or higher.`);
    const units = Math.round((input.current - room.lastReading) * 100) / 100;
    const amount = Math.round(units * input.rate);
    const shares = splitBill(amount, input.tenantIds);
    tx.set(doc(col.readings), {
      roomId: room.id, roomNumber: room.number, date: input.date, previous: room.lastReading,
      previousDate: room.lastReadingDate, current: input.current, units, rate: input.rate, amount, shares,
      createdAt: Date.now(),
    } satisfies Omit<Reading, 'id'>);
    tx.update(roomRef, { lastReading: input.current, lastReadingDate: input.date });
    for (const [id, share] of Object.entries(shares)) tx.update(doc(col.tenants, id), { ebDue: increment(share) });
  });
}

/** Only the newest reading can go: older ones are the starting point of the next bill. */
export async function deleteReading(id: string) {
  await runTransaction(db, async (tx) => {
    const ref = doc(col.readings, id);
    const r = await need<Reading>(tx, ref, 'reading');
    const roomRef = doc(col.rooms, r.roomId);
    const room = await need<Room>(tx, roomRef, 'room');
    if (room.lastReading !== r.current || room.lastReadingDate !== r.date) {
      throw new Error('Only the latest reading can be deleted.');
    }
    const refs = Object.keys(r.shares).map((t) => doc(col.tenants, t));
    const snaps = await Promise.all(refs.map((t) => tx.get(t)));
    for (const s of snaps) if (s.exists()) tx.update(s.ref, { ebDue: increment(-r.shares[s.id]) });
    tx.update(roomRef, { lastReading: r.previous, lastReadingDate: r.previousDate });
    tx.delete(ref);
  });
}

// Expenses, settings, access

export async function saveExpense(id: string | null, input: Omit<Expense, 'id'>) {
  await set(id ? doc(col.expenses, id) : doc(col.expenses), input);
}
export const deleteExpense = (id: string) => remove(doc(col.expenses, id));
export const saveSettings = (s: Settings) => set(settingsRef, s);
export const addMember = (email: string, role: Member['role']) => set(memberRef(email), { role });
export const removeMember = (email: string) => remove(memberRef(email));
