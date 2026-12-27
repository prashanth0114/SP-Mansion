import { addDays, addMonths, daysBetween, monthKey } from './dates';
import type { Expense, ISODate, Payment, PaymentType, Tenant } from './types';

type RentState = Pick<Tenant, 'rent' | 'dueDay' | 'nextDue' | 'rentCredit'>;

/** Rent owed as of `now`, across every month that has fallen due. */
export function rentOwed(t: RentState & Pick<Tenant, 'status'>, now: ISODate): number {
  if (t.status !== 'active' || t.rent <= 0) return 0;
  let months = 0;
  while (addMonths(t.nextDue, months, t.dueDay) <= now) months++;
  return Math.max(0, months * t.rent - t.rentCredit);
}

/** What it takes to clear the earliest unpaid month, or everything overdue if that is more. */
export function rentToCollect(t: Tenant, now: ISODate): number {
  return rentOwed(t, now) || Math.max(0, t.rent - t.rentCredit);
}

export type RentChange = { nextDue: ISODate; rentCredit: number; monthsCovered: number; creditChange: number };

/** Part payments build up as credit; each full month of credit moves the due date on. */
export function applyRent(t: RentState, amount: number): RentChange {
  const total = t.rentCredit + amount;
  const months = t.rent > 0 ? Math.floor(total / t.rent) : 0;
  const rentCredit = total - months * t.rent;
  return {
    nextDue: addMonths(t.nextDue, months, t.dueDay),
    rentCredit,
    monthsCovered: months,
    creditChange: rentCredit - t.rentCredit,
  };
}

/** Undoes a payment, even if later payments were recorded or the rent has changed since. */
export function reverseRent(t: RentState, p: Pick<Payment, 'monthsCovered' | 'creditChange'>) {
  let months = p.monthsCovered;
  let rentCredit = t.rentCredit - p.creditChange;
  while (rentCredit < 0 && t.rent > 0) {
    rentCredit += t.rent;
    months++;
  }
  while (t.rent > 0 && rentCredit >= t.rent) {
    rentCredit -= t.rent;
    months--;
  }
  return { nextDue: addMonths(t.nextDue, -months, t.dueDay), rentCredit };
}

/** Whole-rupee split that always adds back up to the bill. */
export function splitBill(amount: number, tenantIds: string[]): Record<string, number> {
  if (!tenantIds.length) return {};
  const total = Math.round(amount);
  const base = Math.floor(total / tenantIds.length);
  const extra = total - base * tenantIds.length;
  return Object.fromEntries(tenantIds.map((id, i) => [id, base + (i < extra ? 1 : 0)]));
}

/** A deposit is owed back to the tenant, so it is income only once it is deducted. */
const INCOME: PaymentType[] = ['rent', 'eb', 'deduction', 'other'];
export const isIncome = (type: PaymentType) => INCOME.includes(type);

/** How a payment moves the deposit held for a tenant. */
export function advanceChange(type: PaymentType, amount: number): number {
  if (type === 'advance') return amount;
  if (type === 'refund' || type === 'deduction') return -amount;
  return 0;
}

export type MonthTotals = { month: string; income: number; expense: number; net: number };

export function monthTotals(months: string[], payments: Payment[], expenses: Expense[]): MonthTotals[] {
  const rows = new Map(months.map((m) => [m, { month: m, income: 0, expense: 0, net: 0 }]));
  for (const p of payments) {
    const row = rows.get(monthKey(p.date));
    if (row && isIncome(p.type)) row.income += p.amount;
  }
  for (const e of expenses) {
    const row = rows.get(monthKey(e.date));
    if (row) row.expense += e.amount;
  }
  return [...rows.values()].map((r) => ({ ...r, net: r.income - r.expense }));
}

export function lastMonths(now: ISODate, count: number): string[] {
  return Array.from({ length: count }, (_, i) => monthKey(addMonths(now, i - count + 1, 1)));
}

export type RentStatus = 'overdue' | 'soon' | 'paid';

export function rentStatus(t: Tenant, now: ISODate): RentStatus {
  if (t.status !== 'active' || t.rent <= 0) return 'paid';
  const days = daysBetween(now, t.nextDue);
  return days < 0 ? 'overdue' : days <= 7 ? 'soon' : 'paid';
}

/** Overdue first, then everything due within `days`. */
export function upcomingRent(tenants: Tenant[], now: ISODate, days = 7): Tenant[] {
  const until = addDays(now, days);
  return tenants
    .filter((t) => t.status === 'active' && t.rent > 0 && t.nextDue <= until)
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue) || a.name.localeCompare(b.name));
}
