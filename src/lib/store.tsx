import { doc, onSnapshot, orderBy, query, where, writeBatch, type DocumentReference, type Query } from 'firebase/firestore';
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { updateRentWidget } from '@/widget/rent-widget';

import { useAuth } from './auth';
import { buildingIdOf, isProperty } from './beds';
import { withCycle } from './cycle';
import { addMonths, formatDate, today } from './dates';
import { col, publicRef, settingsRef } from './db';
import { changes, contactAsTenant, placeAsRoom, toContact, toPlace, toPublic, type Contact, type Place } from './directory';
import { friendlyError } from './errors';
import { db } from './firebase';
import { rentToCollect, upcomingRent } from './ledger';
import { rupees } from './money';
import { clearReminders, scheduleReminders } from './notifications';
import { planReminders } from './reminders';
import { isOffice } from './roles';
import type { Building, Expense, ISODate, Payment, Reading, Room, Settings, Tenant } from './types';

export const DEFAULT_SETTINGS: Settings = { propertyName: 'SP Mansion', buildings: [{ id: 'main', name: 'SP Mansion' }], ebRate: 8, remindDaysBefore: 3, remindHour: 9 };
/** How many months the Money tab can look back. */
export const HISTORY_MONTHS = 12;

type Store = {
  ready: boolean;
  error: string | null;
  now: ISODate;
  rooms: Room[];
  tenants: Tenant[];
  active: Tenant[];
  payments: Payment[];
  expenses: Expense[];
  settings: Settings;
};
const Context = createContext<Store | null>(null);

export function useStore(): Store {
  const s = use(Context);
  if (!s) throw new Error('StoreProvider is missing');
  return s;
}
export const useRoom = (id?: string) => useStore().rooms.find((r) => r.id === id);
export const useTenant = (id?: string) => useStore().tenants.find((t) => t.id === id);

/** Live list for a query. Pass null to stay idle. `key` identifies the query. */
function useLive<T>(key: string | null, make: () => Query) {
  const [state, setState] = useState<{ key: string | null; rows: T[] | null; error: string | null }>({ key: null, rows: null, error: null });
  useEffect(() => {
    if (!key) return;
    return onSnapshot(
      make(),
      (snap) => setState({ key, rows: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T), error: null }),
      (e) => setState({ key, rows: null, error: friendlyError(e) }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the query
  }, [key]);
  return state.key === key ? state : { key, rows: null, error: null };
}

const newest = (a: { date: string; createdAt: number }, b: { date: string; createdAt: number }) =>
  b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

export function useTenantPayments(tenantId: string) {
  const { rows } = useLive<Payment>(`payments/${tenantId}`, () => query(col.payments, where('tenantId', '==', tenantId)));
  return rows ? [...rows].sort(newest) : null;
}
export function useRoomReadings(roomId: string) {
  const { rows } = useLive<Reading>(`readings/${roomId}`, () => query(col.readings, where('roomId', '==', roomId)));
  return rows ? [...rows].sort((a, b) => b.createdAt - a.createdAt) : null;
}

/** Every meter reading since `since`, for the electricity page. */
export function useReadings(since: ISODate) {
  return useLive<Reading>(`readings>${since}`, () => query(col.readings, where('date', '>=', since), orderBy('date', 'desc')));
}

/** Today's date, refreshed at midnight and whenever the app comes back to the front. */
function useToday(): ISODate {
  const [now, setNow] = useState(today);
  useEffect(() => {
    const check = () => setNow(today());
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return now;
}

/** Building by building, floor by floor, with shops and houses after the rooms of their floor. */
const byPlace = (buildings: Building[]) => {
  const at = (r: Room) => buildings.findIndex((b) => b.id === buildingIdOf(r));
  return (a: Room, b: Room) => at(a) - at(b) || a.floor - b.floor || Number(isProperty(a)) - Number(isProperty(b)) || byNumber(a, b);
};
const byNumber = (a: Room, b: Room) => a.number.localeCompare(b.number, undefined, { numeric: true });

export function StoreProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const { status } = auth;
  const signedIn = status === 'ready';
  const office = auth.status === 'ready' && isOffice(auth.member.role);
  const lockedOut = status === 'signedOut' || status === 'noAccess';
  const now = useToday();
  const since = addMonths(now, 1 - HISTORY_MONTHS, 1);
  // Staff never ask for the full records: the rules would refuse, and the phone should not hold them.
  const on = (key: string) => (office ? key : null);

  const rooms = useLive<Room>(on('rooms'), () => col.rooms);
  const tenants = useLive<Tenant>(on('tenants'), () => col.tenants);
  const payments = useLive<Payment>(on(`payments>${since}`), () => query(col.payments, where('date', '>=', since), orderBy('date', 'desc')));
  const expenses = useLive<Expense>(on(`expenses>${since}`), () => query(col.expenses, where('date', '>=', since), orderBy('date', 'desc')));
  const contacts = useLive<Contact>(signedIn ? 'contacts' : null, () => col.contacts);
  const places = useLive<Place>(signedIn ? 'places' : null, () => col.places);
  const [shared, setShared] = useState<{ value: Partial<Settings>; done: boolean }>({ value: {}, done: false });
  const [saved, setSaved] = useState<{ value: Partial<Settings>; done: boolean }>({ value: {}, done: false });

  useEffect(() => {
    if (!office) return;
    return onSnapshot(settingsRef, (d) => setSaved({ value: d.data() ?? {}, done: true }), () => setSaved({ value: {}, done: true }));
  }, [office]);
  useEffect(() => {
    if (!signedIn) return;
    return onSnapshot(publicRef, (d) => setShared({ value: d.data() ?? {}, done: true }), () => setShared({ value: {}, done: true }));
  }, [signedIn]);

  const store = useMemo<Store>(() => {
    const values = office ? saved.value : shared.value;
    const settings: Settings = { ...DEFAULT_SETTINGS, ...values };
    // Before buildings could be named, the mansion and its building were the same thing.
    if (!values.buildings?.length) settings.buildings = [{ id: 'main', name: settings.propertyName }];
    const roomRows = office ? rooms.rows : places.rows?.map(placeAsRoom);
    const people = office ? tenants.rows?.map(withCycle) : contacts.rows?.map(contactAsTenant);
    const all = [...(people ?? [])].sort((a, b) => a.name.localeCompare(b.name));
    return {
      ready: Boolean(roomRows && people && (office ? payments.rows && expenses.rows && saved.done : shared.done)),
      error: office ? rooms.error ?? tenants.error ?? payments.error ?? expenses.error : places.error ?? contacts.error,
      now,
      rooms: [...(roomRows ?? [])].sort(byPlace(settings.buildings)),
      tenants: all,
      active: all.filter((t) => t.status === 'active').sort((a, b) => a.bed.localeCompare(b.bed)),
      payments: [...(payments.rows ?? [])].sort(newest),
      expenses: [...(expenses.rows ?? [])].sort(newest),
      settings,
    };
  }, [office, rooms, tenants, payments, expenses, saved, contacts, places, shared, now]);

  // Keep the copies that staff read in step with the full records. Any owner's or manager's phone
  // does this, so changes made elsewhere, and records from before staff existed, are covered too.
  const syncFailed = useRef(false);
  useEffect(() => {
    if (!office || !store.ready || !contacts.rows || !places.rows || !shared.done || syncFailed.current) return;
    const timer = setTimeout(() => {
      const people = changes<Contact>(store.active, contacts.rows!, toContact);
      const spots = changes<Place>(store.rooms, places.rows!, toPlace);
      const jobs: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
      const plan = (at: (id: string) => DocumentReference, c: { save: { id: string }[]; drop: string[] }) => {
        for (const { id, ...data } of c.save) jobs.push((b) => b.set(at(id), data));
        for (const id of c.drop) jobs.push((b) => b.delete(at(id)));
      };
      plan((id) => doc(col.contacts, id), people);
      plan((id) => doc(col.places, id), spots);
      const general = toPublic(store.settings);
      const before = shared.value.buildings && shared.value.propertyName ? toPublic(shared.value as Settings) : null;
      if (JSON.stringify(general) !== JSON.stringify(before)) jobs.push((b) => b.set(publicRef, general));
      for (let i = 0; i < jobs.length; i += 400) {
        const batch = writeBatch(db);
        for (const job of jobs.slice(i, i + 400)) job(batch);
        // Retrying a refused write would loop, because the refusal itself changes the data.
        batch.commit().catch((e) => {
          syncFailed.current = true;
          console.warn('Staff lists not updated', e);
        });
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [office, store, contacts.rows, places.rows, shared]);

  // Reminders and the widget follow the data. Waiting a moment groups the first few snapshots.
  const { ready, active, rooms: roomList, settings } = store;
  useEffect(() => {
    if (lockedOut || (signedIn && !office)) {
      // Staff get no rent reminders, and names must not linger on the phone of someone who lost access.
      clearReminders().catch(() => {});
      updateRentWidget({ heading: 'Upcoming rent', total: 'Open Illam', rows: [] });
      return;
    }
    if (!signedIn || !ready) return;
    const timer = setTimeout(() => {
      scheduleReminders(planReminders(active, roomList, settings, new Date(), now)).catch((e) => console.warn('Reminders not scheduled', e));
      const due = upcomingRent(active, now);
      updateRentWidget({
        heading: due.length ? `Rent to collect · ${due.length} ${due.length === 1 ? 'person' : 'people'}` : 'Upcoming rent',
        total: due.length ? rupees(due.reduce((n, t) => n + rentToCollect(t, now), 0)) : 'All clear this week',
        rows: due.slice(0, 3).map((t) => ({
          name: t.name, amount: rupees(rentToCollect(t, now)), when: formatDate(t.nextDue).slice(0, -5), late: t.nextDue < now,
        })),
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [lockedOut, signedIn, office, ready, active, roomList, settings, now]);

  return <Context value={store}>{children}</Context>;
}
