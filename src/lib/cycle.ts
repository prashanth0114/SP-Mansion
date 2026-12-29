import { addMonths, formatDate, monthKey, monthLong, parts } from './dates';
import type { ISODate, Tenant } from './types';

/**
 * Rent is collected on the 1st. Someone who joins mid-month first pays one full month, which
 * covers them up to the same day of the next month; on that next 1st they pay only the days left.
 * Joined 20 Dec: full rent on 20 Dec, 11 days on 1 Jan, full rent from 1 Feb.
 */
export type Cycle = Pick<Tenant, 'cycleStart'>;

const first = (iso: ISODate, months = 0) => addMonths(iso, months, 1);
const daysIn = (iso: ISODate) => parts(addMonths(iso, 0, 31)).d;

/** The 1st that may be a part month, or null when they started on a 1st. */
const partDue = (c: Cycle) => (parts(c.cycleStart).d === 1 ? null : first(c.cycleStart, 1));

/** Days of rent payable for the month starting on `due`, or null for a full month. */
export function partDays(c: Cycle, due: ISODate): number | null {
  return due === partDue(c) ? Math.max(0, daysIn(due) - parts(c.cycleStart).d) : null;
}

export function charge(c: Cycle & Pick<Tenant, 'rent'>, due: ISODate): number {
  const days = partDays(c, due);
  return days === null ? c.rent : Math.round((c.rent * days) / daysIn(due));
}

/** The due date after `due`. A month with no days left to pay is skipped. */
export function nextDueDate(c: Cycle, due: ISODate): ISODate {
  if (due < c.cycleStart) return addMonths(due, 1, parts(c.cycleStart).d);
  const next = first(due, 1);
  return partDays(c, next) === 0 ? first(due, 2) : next;
}

/** The due date before `due`. Months before the cycle began keep the old day of the month. */
export function previousDueDate(c: Cycle, due: ISODate): ISODate {
  if (due <= c.cycleStart) return addMonths(due, -1, parts(c.cycleStart).d);
  const before = first(due, -1);
  if (before <= c.cycleStart) return c.cycleStart;
  return partDays(c, before) === 0 ? c.cycleStart : before;
}

/** What the rent due on `due` pays for, in words. */
export function describeMonth(c: Cycle, due: ISODate): string {
  const days = partDays(c, due);
  if (days !== null) return `${monthLong(monthKey(due))} (${days} day${days === 1 ? '' : 's'})`;
  const { d } = parts(due);
  return d === 1 ? monthLong(monthKey(due)) : `${formatDate(due)} to ${formatDate(addMonths(due, 1, d))}`;
}

/** Due dates someone can be set to: their joining date, then the 1sts, ending with the next one after `now`. */
export function dueChoices(c: Cycle, now: ISODate, count = 4): ISODate[] {
  const list = [c.cycleStart];
  while (list[list.length - 1] <= now) list.push(nextDueDate(c, list[list.length - 1]));
  return list.slice(-count);
}

/** Moves a due date along when the joining date is corrected, keeping the same months paid. */
export function shiftDue(from: Cycle, to: Cycle, due: ISODate): ISODate {
  if (due <= from.cycleStart) return to.cycleStart;
  const firstDue = nextDueDate(to, to.cycleStart);
  return due < firstDue || due === nextDueDate(from, from.cycleStart) ? firstDue : due;
}

/** People saved before rent moved to the 1st had their own due day and none of the newer fields. */
type Saved = Omit<Tenant, 'cycleStart' | 'maintenance' | 'maintenanceDue'> & Partial<Tenant> & { dueDay?: number };

/** Reads an older record as if it had always been on the 1st. Nothing already paid is lost or charged twice. */
export function withCycle(t: Saved): Tenant {
  const { dueDay, ...rest } = t;
  const base = { ...rest, maintenance: t.maintenance ?? 0, maintenanceDue: t.maintenanceDue ?? 0 };
  if (t.cycleStart) return { ...base, cycleStart: t.cycleStart };
  // Their next due date is a month after the day they are paid from.
  const unpaid = t.nextDue === t.joinDate;
  const cycleStart = unpaid ? t.joinDate : addMonths(t.nextDue, -1, dueDay);
  const moved: Tenant = { ...base, cycleStart, nextDue: unpaid ? t.joinDate : nextDueDate({ cycleStart }, cycleStart) };
  while (t.rent > 0 && moved.rentCredit >= charge(moved, moved.nextDue)) {
    moved.rentCredit -= charge(moved, moved.nextDue);
    moved.nextDue = nextDueDate(moved, moved.nextDue);
  }
  return moved;
}
