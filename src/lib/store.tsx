import { onSnapshot, orderBy, query, where, type Query } from 'firebase/firestore';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { updateRentWidget } from '@/widget/rent-widget';

import { useAuth } from './auth';
import { isProperty } from './beds';
import { withCycle } from './cycle';
import { addMonths, formatDate, today } from './dates';
import { col, settingsRef } from './db';
import { friendlyError } from './errors';
import { rentToCollect, upcomingRent } from './ledger';
import { rupees } from './money';
import { clearReminders, scheduleReminders } from './notifications';
import { planReminders } from './reminders';
import type { Expense, ISODate, Payment, Reading, Room, Settings, Tenant } from './types';

export const DEFAULT_SETTINGS: Settings = { propertyName: 'SP Mansion', ebRate: 8, remindDaysBefore: 3, remindHour: 9 };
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

const byRoomNumber = (a: Room, b: Room) =>
  Number(isProperty(a)) - Number(isProperty(b)) || a.floor - b.floor || a.number.localeCompare(b.number, undefined, { numeric: true });

export function StoreProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const signedIn = status === 'ready';
  const lockedOut = status === 'signedOut' || status === 'noAccess';
  const now = useToday();
  const since = addMonths(now, 1 - HISTORY_MONTHS, 1);
  const on = (key: string) => (signedIn ? key : null);

  const rooms = useLive<Room>(on('rooms'), () => col.rooms);
  const tenants = useLive<Tenant>(on('tenants'), () => col.tenants);
  const payments = useLive<Payment>(on(`payments>${since}`), () => query(col.payments, where('date', '>=', since), orderBy('date', 'desc')));
  const expenses = useLive<Expense>(on(`expenses>${since}`), () => query(col.expenses, where('date', '>=', since), orderBy('date', 'desc')));
  const [saved, setSaved] = useState<{ value: Partial<Settings>; done: boolean }>({ value: {}, done: false });

  useEffect(() => {
    if (!signedIn) return;
    return onSnapshot(settingsRef, (d) => setSaved({ value: d.data() ?? {}, done: true }), () => setSaved({ value: {}, done: true }));
  }, [signedIn]);

  const store = useMemo<Store>(() => {
    const all = (tenants.rows ?? []).map(withCycle).sort((a, b) => a.name.localeCompare(b.name));
    return {
      ready: Boolean(rooms.rows && tenants.rows && payments.rows && expenses.rows && saved.done),
      error: rooms.error ?? tenants.error ?? payments.error ?? expenses.error,
      now,
      rooms: [...(rooms.rows ?? [])].sort(byRoomNumber),
      tenants: all,
      active: all.filter((t) => t.status === 'active').sort((a, b) => a.bed.localeCompare(b.bed)),
      payments: [...(payments.rows ?? [])].sort(newest),
      expenses: [...(expenses.rows ?? [])].sort(newest),
      settings: { ...DEFAULT_SETTINGS, ...saved.value },
    };
  }, [rooms, tenants, payments, expenses, saved, now]);

  // Reminders and the widget follow the data. Waiting a moment groups the first few snapshots.
  const { ready, active, rooms: roomList, settings } = store;
  useEffect(() => {
    if (lockedOut) {
      // Names must not linger on the phone of someone who lost access.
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
  }, [lockedOut, signedIn, ready, active, roomList, settings, now]);

  return <Context value={store}>{children}</Context>;
}
