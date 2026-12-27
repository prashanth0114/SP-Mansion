import type { ISODate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): ISODate => toISO(new Date());

export function parts(iso: ISODate) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

/** Local midnight. */
export function toDate(iso: ISODate): Date {
  const { y, m, d } = parts(iso);
  return new Date(y, m - 1, d);
}

export function isISODate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toISO(toDate(value)) === value;
}

export function addDays(iso: ISODate, days: number): ISODate {
  const { y, m, d } = parts(iso);
  return toISO(new Date(y, m - 1, d + days));
}

/** Moves by whole months onto `day`, or the month's last day when it is shorter. */
export function addMonths(iso: ISODate, months: number, day = parts(iso).d): ISODate {
  const { y, m } = parts(iso);
  const first = new Date(y, m - 1 + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toISO(new Date(first.getFullYear(), first.getMonth(), Math.min(day, last)));
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

export const monthKey = (iso: ISODate) => iso.slice(0, 7);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const monthShort = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1];
export const monthLong = (key: string) => `${LONG[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

export function formatDate(iso: ISODate): string {
  const { y, m, d } = parts(iso);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function relativeDue(due: ISODate, now: ISODate): string {
  const n = daysBetween(now, due);
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n > 1) return `Due in ${n} days`;
  return n === -1 ? '1 day late' : `${-n} days late`;
}
