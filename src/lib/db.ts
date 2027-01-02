import {
  collection, doc, increment, runTransaction,
  type DocumentReference, type Transaction,
} from 'firebase/firestore';

import { withCycle } from './cycle';
import { today } from './dates';
import { db } from './firebase';
import { advanceChange, applyRent, reverseRent, splitBill, type RentChange } from './ledger';
import type { Expense, ISODate, Payment, PayMethod, Reading, Role, Room, Settings, StoredFile, Tenant, TenantDoc } from './types';

export const col = {
  rooms: collection(db, 'rooms'),
  tenants: collection(db, 'tenants'),
  payments: collection(db, 'payments'),
  expenses: collection(db, 'expenses'),
  readings: collection(db, 'readings'),
  members: collection(db, 'members'),
  contacts: collection(db, 'contacts'),
  places: collection(db, 'places'),
};
export const settingsRef = doc(db, 'settings', 'app');
export const publicRef = doc(db, 'settings', 'public');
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

/** Older records are read, and from then on saved, with rent due on the 1st. */
const needTenant = async (tx: Transaction, ref: DocumentReference) => withCycle(await need<Tenant>(tx, ref, 'tenant'));
const rentState = (t: Tenant) => ({ cycleStart: t.cycleStart, nextDue: t.nextDue, rentCredit: t.rentCredit });

// Rooms

export type RoomInput = Omit<Room, 'id'>;

export const createRoom = (input: RoomInput) => set(doc(col.rooms), input);
export const updateRoom = (id: string, patch: Partial<RoomInput>) => write((tx) => tx.update(doc(col.rooms, id), patch));

export const deleteRoom = (id: string) => remove(doc(col.rooms, id));

// Tenants

export type TenantInput = Omit<
  Tenant,
  'id' | 'photo' | 'documents' | 'advanceHeld' | 'vacatedDate' | 'status' | 'rentCredit' | 'ebDue' | 'maintenanceDue'
>;

/** What was handed over on joining. Each amount becomes its own payment entry. */
export type Joining = { rent: number; advance: number; maintenance: number; method: PayMethod; roomNumber: string; issuer: string };

/** Adds the person, or moves a past one back in, and records what they paid, all in one step. */
export async function joinTenant(
  id: string,
  input: TenantInput,
  files: { photo: StoredFile | null; documents: TenantDoc[] },
  joining: Joining,
  rejoin: boolean,
): Promise<Payment[]> {
  return runTransaction(db, async (tx) => {
    const ref = doc(col.tenants, id);
    if (rejoin) {
      const before = await needTenant(tx, ref);
      if (before.status === 'active') throw new Error(`${before.name} already lives here.`);
    }
    const start = { rent: input.rent, cycleStart: input.cycleStart, nextDue: input.nextDue, rentCredit: 0 };
    const change = joining.rent > 0 ? applyRent(start, joining.rent) : null;
    const person = {
      ...input, ...files, vacatedDate: null, status: 'active',
      advanceHeld: joining.advance,
      maintenanceDue: input.maintenance - joining.maintenance,
      nextDue: change?.nextDue ?? input.nextDue,
      rentCredit: change?.rentCredit ?? 0,
    };
    if (rejoin) tx.update(ref, person);
    else tx.set(ref, { ...person, ebDue: 0 });

    // One shared moment marks these as one receipt.
    const createdAt = Date.now();
    const date = input.joinDate < today() ? input.joinDate : today();
    return (['rent', 'advance', 'maintenance'] as const).filter((type) => joining[type] > 0).map((type) => {
      const payRef = doc(col.payments);
      const payment: Omit<Payment, 'id'> = {
        tenantId: id, tenantName: input.name, roomNumber: joining.roomNumber, type, amount: joining[type], date,
        method: joining.method, note: '', issuer: joining.issuer, monthsCovered: 0, creditChange: 0, createdAt,
        ...(type === 'rent' && change ? rentEntry(start, change) : {}),
      };
      tx.set(payRef, payment);
      return { id: payRef.id, ...payment };
    });
  });
}

/** `cycle` is given only when the dates were edited, so a payment saved meanwhile is not undone. */
export async function updateTenant(
  id: string,
  patch: Partial<Omit<Tenant, 'id'>>,
  cycle: Pick<Tenant, 'cycleStart' | 'nextDue'> | null,
) {
  await runTransaction(db, async (tx) => {
    const ref = doc(col.tenants, id);
    const t = await needTenant(tx, ref);
    tx.update(ref, {
      ...patch, ...rentState(t), ...cycle,
      maintenanceDue: t.maintenanceDue + (patch.maintenance ?? t.maintenance) - t.maintenance,
    });
  });
}
export const deleteTenant = (id: string) => remove(doc(col.tenants, id));

/** Settles the deposit: what is refunded goes back, the remainder is kept as a deduction. */
export async function vacateTenant(
  tenantId: string,
  v: { date: ISODate; refund: number; method: PayMethod; note: string; roomNumber: string },
) {
  await runTransaction(db, async (tx) => {
    const ref = doc(col.tenants, tenantId);
    const t = await needTenant(tx, ref);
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

type RentEntry = Pick<Payment, 'monthsCovered' | 'creditChange' | 'dueBefore' | 'rentFor'>;
const rentEntry = (t: Pick<Tenant, 'nextDue'>, c: RentChange): RentEntry =>
  ({ monthsCovered: c.monthsCovered, creditChange: c.creditChange, dueBefore: t.nextDue, rentFor: c.rentFor });

export type PaymentInput = Pick<Payment, 'tenantId' | 'roomNumber' | 'type' | 'amount' | 'date' | 'method' | 'note' | 'issuer'>;

export async function addPayment(input: PaymentInput): Promise<Payment> {
  return runTransaction(db, async (tx) => {
    const ref = doc(col.tenants, input.tenantId);
    const t = await needTenant(tx, ref);
    let rent: RentEntry = { monthsCovered: 0, creditChange: 0 };
    if (input.type === 'rent') {
      const change = applyRent(t, input.amount);
      rent = rentEntry(t, change);
      tx.update(ref, rentState({ ...t, nextDue: change.nextDue, rentCredit: change.rentCredit }));
    } else if (input.type === 'eb') {
      tx.update(ref, { ebDue: t.ebDue - input.amount });
    } else if (input.type === 'maintenance') {
      tx.update(ref, { maintenanceDue: t.maintenanceDue - input.amount });
    } else {
      const change = advanceChange(input.type, input.amount);
      if (change) tx.update(ref, { advanceHeld: t.advanceHeld + change });
    }
    const payRef = doc(col.payments);
    const payment: Omit<Payment, 'id'> = { ...input, tenantName: t.name, ...rent, createdAt: Date.now() };
    tx.set(payRef, payment);
    return { id: payRef.id, ...payment };
  });
}

export async function deletePayment(id: string) {
  await runTransaction(db, async (tx) => {
    const payRef = doc(col.payments, id);
    const p = await need<Payment>(tx, payRef, 'payment');
    const ref = doc(col.tenants, p.tenantId);
    const snap = await tx.get(ref);
    if (snap.exists()) {
      const t = withCycle({ id: snap.id, ...snap.data() } as Tenant);
      if (p.type === 'rent') tx.update(ref, rentState({ ...t, ...reverseRent(t, p) }));
      else if (p.type === 'maintenance') tx.update(ref, { maintenanceDue: t.maintenanceDue + p.amount });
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
export const saveSettings = (s: Settings) => write((tx) => tx.set(settingsRef, s, { merge: true }));
export const setRole = (email: string, role: Role) => write((tx) => tx.set(memberRef(email), { role }, { merge: true }));
/** First sign-in. An entry that already exists, such as a blocked one, is left alone. */
export const joinAsStaff = (email: string, name: string) => runTransaction(db, async (tx) => {
  const ref = memberRef(email);
  if (!(await tx.get(ref)).exists()) tx.set(ref, { role: 'staff', name: name.slice(0, 100) });
});
