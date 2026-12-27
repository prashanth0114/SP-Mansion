import { describe, expect, it } from 'vitest';

import { addMonths, daysBetween, isISODate, relativeDue } from '../src/lib/dates';
import { advanceChange, applyRent, lastMonths, monthTotals, rentOwed, reverseRent, splitBill, upcomingRent } from '../src/lib/ledger';
import { parseAmount, rupees, shortRupees } from '../src/lib/money';
import { planReminders } from '../src/lib/reminders';
import type { Expense, Payment, Room, Tenant } from '../src/lib/types';

const tenant = (p: Partial<Tenant> = {}): Tenant => ({
  id: 't1', name: 'Arun', phone: '', bed: 'A', roomId: 'r1', idType: 'work', organisation: '', emergencyPhone: '',
  notes: '', photo: null, documents: [], rent: 6000, advance: 12000, advanceHeld: 12000, joinDate: '2026-01-05',
  vacatedDate: null, status: 'active', dueDay: 5, nextDue: '2026-02-05', rentCredit: 0, ebDue: 0, reminders: true, ...p,
});

describe('dates', () => {
  it('keeps the renewal day through short months', () => {
    expect(addMonths('2026-01-31', 1, 31)).toBe('2026-02-28');
    expect(addMonths('2026-02-28', 1, 31)).toBe('2026-03-31');
    expect(addMonths('2027-12-31', 2, 31)).toBe('2028-02-29');
    expect(addMonths('2026-01-05', -1, 5)).toBe('2025-12-05');
  });
  it('validates and compares', () => {
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('2026-02-28')).toBe(true);
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(relativeDue('2026-02-05', '2026-02-06')).toBe('1 day late');
  });
});

describe('money', () => {
  it('groups the Indian way', () => {
    expect(rupees(125000)).toBe('₹1,25,000');
    expect(rupees(12345678)).toBe('₹1,23,45,678');
    expect(rupees(999)).toBe('₹999');
    expect(rupees(-6000)).toBe('−₹6,000');
    expect(shortRupees(125000)).toBe('₹1.3L');
  });
  it('rejects anything that is not an amount', () => {
    expect(parseAmount('6,000')).toBe(6000);
    for (const bad of ['', '-5', '1.234', 'abc', '1e5']) expect(parseAmount(bad)).toBeNull();
  });
});

describe('rent', () => {
  it('counts every month that has fallen due', () => {
    expect(rentOwed(tenant(), '2026-02-04')).toBe(0);
    expect(rentOwed(tenant(), '2026-02-05')).toBe(6000);
    expect(rentOwed(tenant({ rentCredit: 1000 }), '2026-04-10')).toBe(17000);
    expect(rentOwed(tenant({ status: 'vacated' }), '2026-04-10')).toBe(0);
    expect(rentOwed(tenant({ rent: 0 }), '2026-04-10')).toBe(0);
  });
  it('handles full, part and advance months', () => {
    expect(applyRent(tenant(), 6000)).toMatchObject({ nextDue: '2026-03-05', rentCredit: 0, monthsCovered: 1 });
    expect(applyRent(tenant(), 2000)).toMatchObject({ nextDue: '2026-02-05', rentCredit: 2000, monthsCovered: 0 });
    expect(applyRent(tenant({ rentCredit: 2000 }), 16500)).toMatchObject({ nextDue: '2026-05-05', rentCredit: 500, monthsCovered: 3 });
  });
  it('returns to the start when payments are undone in any order', () => {
    const start = tenant({ dueDay: 31, nextDue: '2026-01-31' });
    for (const amounts of [[6000], [2000, 4000], [2500, 9000, 500], [18000, 100]]) {
      for (const flip of [false, true]) {
        let t = start;
        const done = amounts.map((a) => {
          const c = applyRent(t, a);
          t = { ...t, nextDue: c.nextDue, rentCredit: c.rentCredit };
          return c;
        });
        for (const c of flip ? done : done.reverse()) t = { ...t, ...reverseRent(t, c) };
        expect([t.nextDue, t.rentCredit]).toEqual(['2026-01-31', 0]);
      }
    }
  });
  it('lists overdue before upcoming', () => {
    const list = [tenant({ id: 'a', nextDue: '2026-02-12' }), tenant({ id: 'b', nextDue: '2026-01-05' }), tenant({ id: 'c', nextDue: '2026-03-05' })];
    expect(upcomingRent(list, '2026-02-06').map((t) => t.id)).toEqual(['b', 'a']);
  });
});

describe('accounts', () => {
  it('splits a bill without losing a rupee', () => {
    expect(splitBill(100, ['a', 'b', 'c'])).toEqual({ a: 34, b: 33, c: 33 });
    expect(splitBill(100, [])).toEqual({});
  });
  it('does not count a deposit as income until it is deducted', () => {
    const pay = (type: Payment['type'], amount: number) => ({ type, amount, date: '2026-02-03' }) as Payment;
    const [m] = monthTotals(['2026-02'], [pay('rent', 6000), pay('advance', 12000), pay('refund', 9000), pay('deduction', 3000)],
      [{ amount: 1500, date: '2026-02-10' } as Expense, { amount: 99, date: '2026-01-10' } as Expense]);
    expect(m).toEqual({ month: '2026-02', income: 9000, expense: 1500, net: 7500 });
    expect(advanceChange('refund', 9000) + advanceChange('deduction', 3000) + advanceChange('advance', 12000)).toBe(0);
  });
  it('lists months oldest first', () => {
    expect(lastMonths('2026-01-31', 3)).toEqual(['2025-11', '2025-12', '2026-01']);
  });
});

describe('reminders', () => {
  const rooms = [{ id: 'r1', number: '101' } as Room];
  const settings = { propertyName: '', ebRate: 8, remindDaysBefore: 2, remindHour: 9 };
  const plan = (t: Tenant[], now = new Date(2026, 1, 1, 8)) => planReminders(t, rooms, settings, now, '2026-02-01');
  const day = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

  it('warns before, on and after the due date, then again next month', () => {
    expect(plan([tenant()]).map((r) => `${day(r.at)} ${r.title}`)).toEqual([
      '2/3 Rent coming up · ₹6,000', '2/5 Rent due today · ₹6,000', '2/6 Rent overdue from 1 tenant', '2/8 Rent overdue from 1 tenant',
      '2/12 Rent overdue from 1 tenant', '2/19 Rent overdue from 1 tenant', '2/26 Rent overdue from 1 tenant',
      '3/3 Rent coming up · ₹6,000', '3/5 Rent due today · ₹6,000', '3/12 Rent overdue from 1 tenant',
    ]);
  });
  it('skips vacated and muted tenants and times already past', () => {
    expect(plan([tenant({ status: 'vacated' }), tenant({ reminders: false })])).toEqual([]);
    const due = tenant({ nextDue: '2026-02-01' });
    expect(day(plan([due], new Date(2026, 1, 1, 10))[0].at)).toBe('2/2');
  });
});
