import { describe, expect, it } from 'vitest';

import { freeBeds, placeOf, receiptName } from '../src/lib/beds';
import { audiences, canMessage, fillMessage, inAudience } from '../src/lib/bulk';
import { charge, describeMonth, dueChoices, nextDueDate, previousDueDate, shiftDue, withCycle } from '../src/lib/cycle';
import { addDays, addMonths, daysBetween, isISODate, relativeDue } from '../src/lib/dates';
import { changes, contactAsTenant, toContact, toPlace } from '../src/lib/directory';
import { advanceChange, applyRent, lastMonths, monthTotals, rentOwed, reverseRent, splitBill, upcomingRent } from '../src/lib/ledger';
import { parseAmount, rupees, shortRupees } from '../src/lib/money';
import { receiptHtml, receiptNo, receiptPayments } from '../src/lib/receipt';
import { planReminders } from '../src/lib/reminders';
import { rolesToGive } from '../src/lib/roles';
import { rentSheetHtml, rentSheetRows } from '../src/lib/rent-sheet';
import type { Expense, Payment, Room, Tenant } from '../src/lib/types';

const tenant = (p: Partial<Tenant> = {}): Tenant => ({
  id: 't1', name: 'Arun', phone: '', bed: 'A', roomId: 'r1', idType: 'work', organisation: '', emergencyPhone: '',
  notes: '', photo: null, documents: [], rent: 6000, advance: 12000, advanceHeld: 12000, joinDate: '2026-01-01',
  maintenance: 0, maintenanceDue: 0, vacatedDate: null, status: 'active', cycleStart: '2026-01-01', nextDue: '2026-02-01', rentCredit: 0, ebDue: 0, reminders: true, ...p,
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
    expect(rentOwed(tenant(), '2026-01-31')).toBe(0);
    expect(rentOwed(tenant(), '2026-02-01')).toBe(6000);
    expect(rentOwed(tenant({ rentCredit: 1000 }), '2026-04-10')).toBe(17000);
    expect(rentOwed(tenant({ status: 'vacated' }), '2026-04-10')).toBe(0);
    expect(rentOwed(tenant({ rent: 0 }), '2026-04-10')).toBe(0);
  });
  it('handles full, part and advance months', () => {
    expect(applyRent(tenant(), 6000)).toMatchObject({ nextDue: '2026-03-01', rentCredit: 0, monthsCovered: 1, rentFor: 'February 2026' });
    expect(applyRent(tenant(), 2000)).toMatchObject({ nextDue: '2026-02-01', rentCredit: 2000, monthsCovered: 0, rentFor: 'part of February 2026' });
    expect(applyRent(tenant({ rentCredit: 2000 }), 16500)).toMatchObject({ nextDue: '2026-05-01', rentCredit: 500, monthsCovered: 3 });
  });
  it('returns to the start when payments are undone in any order', () => {
    const starts = ['2026-01-01', '2026-12-20', '2026-01-31', '2026-01-28'].map((d) => tenant({ joinDate: d, cycleStart: d, nextDue: d }));
    for (const start of starts) {
      for (const amounts of [[6000], [2000, 4000], [2500, 9000, 500], [18000, 100], [6000, 2129, 6000], [7000, 1129, 13000]]) {
        for (const flip of [false, true]) {
          let t = start;
          const done = amounts.map((a) => {
            const c = { ...applyRent(t, a), dueBefore: t.nextDue };
            t = { ...t, nextDue: c.nextDue, rentCredit: c.rentCredit };
            return c;
          });
          for (const c of flip ? done : done.reverse()) t = { ...t, ...reverseRent(t, c) };
          expect([t.nextDue, t.rentCredit]).toEqual([start.nextDue, 0]);
        }
      }
    }
  });
  it('undoes the latest payment exactly after the rent goes up', () => {
    const t = tenant();
    const c = applyRent(t, 7000);
    expect(reverseRent({ ...t, nextDue: c.nextDue, rentCredit: c.rentCredit, rent: 6500 }, { ...c, dueBefore: t.nextDue })).toEqual({ nextDue: '2026-02-01', rentCredit: 0 });
  });
  it('lists overdue before upcoming', () => {
    const list = [tenant({ id: 'a', nextDue: '2026-02-01' }), tenant({ id: 'b', nextDue: '2026-01-01' }), tenant({ id: 'c', nextDue: '2026-03-01' })];
    expect(upcomingRent(list, '2026-01-28').map((t) => t.id)).toEqual(['b', 'a']);
  });
});

describe('rent on the 1st', () => {
  const join = (d: string, rent = 6000) => tenant({ joinDate: d, cycleStart: d, nextDue: d, rent });
  const bills = (d: string, n: number) => {
    const t = join(d);
    const out: [string, number][] = [];
    for (let due = t.nextDue; out.length < n; due = nextDueDate(t, due)) out.push([due, charge(t, due)]);
    return out;
  };
  it('charges a full month on joining, then only the days left, then full months', () => {
    expect(bills('2026-12-20', 4)).toEqual([['2026-12-20', 6000], ['2027-01-01', 2129], ['2027-02-01', 6000], ['2027-03-01', 6000]]);
    expect(describeMonth(join('2026-12-20'), '2027-01-01')).toBe('January 2027 (11 days)');
    expect(describeMonth(join('2026-12-20'), '2026-12-20')).toBe('20 Dec 2026 to 20 Jan 2027');
  });
  it('has no part month for someone who joins on the 1st, or when no days are left', () => {
    expect(bills('2026-12-01', 3)).toEqual([['2026-12-01', 6000], ['2027-01-01', 6000], ['2027-02-01', 6000]]);
    expect(bills('2027-01-31', 3)).toEqual([['2027-01-31', 6000], ['2027-03-01', 6000], ['2027-04-01', 6000]]);
    expect(bills('2027-01-27', 2)).toEqual([['2027-01-27', 6000], ['2027-02-01', 214]]);
  });
  it('steps back the way it came, on every joining day', () => {
    for (let i = 0; i < 400; i++) {
      const t = join(addDays('2027-06-01', i));
      let due = t.nextDue;
      for (let n = 0; n < 5; n++) {
        const next = nextDueDate(t, due);
        expect(next > due).toBe(true);
        expect(previousDueDate(t, next)).toBe(due);
        due = next;
      }
    }
  });
  it('offers sensible due dates and follows a corrected joining date', () => {
    expect(dueChoices({ cycleStart: '2026-12-20' }, '2027-01-05')).toEqual(['2026-12-20', '2027-01-01', '2027-02-01']);
    const [a, b] = [{ cycleStart: '2026-12-20' }, { cycleStart: '2026-12-15' }];
    expect([shiftDue(a, b, '2026-12-20'), shiftDue(a, b, '2027-01-01'), shiftDue(a, b, '2027-03-01')]).toEqual(['2026-12-15', '2027-01-01', '2027-03-01']);
    expect(shiftDue(a, { cycleStart: '2027-01-31' }, '2027-01-01')).toBe('2027-03-01');
  });
  it('moves people from their old due day without losing what they paid', () => {
    const { cycleStart: _, maintenance: _m, maintenanceDue: _d, ...old } = tenant({ joinDate: '2026-10-20' });
    expect(withCycle({ ...old, dueDay: 20, nextDue: '2027-01-20' })).toMatchObject({ cycleStart: '2026-12-20', nextDue: '2027-01-01', rentCredit: 0, maintenanceDue: 0 });
    expect(withCycle({ ...old, dueDay: 20, nextDue: '2027-01-20', rentCredit: 3000 })).toMatchObject({ nextDue: '2027-02-01', rentCredit: 871 });
    expect(withCycle({ ...old, dueDay: 20, nextDue: '2026-10-20' })).toMatchObject({ cycleStart: '2026-10-20', nextDue: '2026-10-20' });
    expect(withCycle({ ...old, dueDay: 1, nextDue: '2027-01-01' })).toMatchObject({ nextDue: '2027-01-01' });
    const t = withCycle({ ...old, dueDay: 20, nextDue: '2027-01-20' });
    expect(withCycle(t)).toEqual(t);
    expect(reverseRent(t, { monthsCovered: 2, creditChange: 0 })).toEqual({ nextDue: '2026-11-20', rentCredit: 0 });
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
  const settings = { propertyName: '', buildings: [], ebRate: 8, remindDaysBefore: 2, remindHour: 9 };
  const plan = (t: Tenant[], now = new Date(2026, 1, 1, 8)) => planReminders(t, rooms, settings, now, '2026-02-01');
  const day = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

  it('warns before, on and after the due date, then again next month', () => {
    expect(plan([tenant()]).map((r) => `${day(r.at)} ${r.title}`)).toEqual([
      '2/1 Rent due today · ₹6,000', '2/2 Rent overdue from 1 tenant', '2/4 Rent overdue from 1 tenant', '2/8 Rent overdue from 1 tenant',
      '2/15 Rent overdue from 1 tenant', '2/22 Rent overdue from 1 tenant', '2/27 Rent coming up · ₹6,000',
      '3/1 Rent due today · ₹6,000', '3/8 Rent overdue from 1 tenant', '3/15 Rent overdue from 1 tenant',
    ]);
    expect(plan([tenant({ cycleStart: '2026-01-20' })])[0].title).toBe('Rent due today · ₹1,714');
  });
  it('skips vacated and muted tenants and times already past', () => {
    expect(plan([tenant({ status: 'vacated' }), tenant({ reminders: false })])).toEqual([]);
    const due = tenant({ nextDue: '2026-02-01' });
    expect(day(plan([due], new Date(2026, 1, 1, 10))[0].at)).toBe('2/2');
  });
});

describe('rent sheet', () => {
  const rooms = [{ id: 'r1', number: '101' }, { id: 'r2', number: '102' }] as Room[];
  const row = (t: Partial<Tenant>) => rentSheetRows(rooms, [tenant(t)], '2026-02-10')[0];

  it('covers the whole month, including rent due later in it', () => {
    expect(row({ nextDue: '2026-03-01' })).toMatchObject({ status: 'Paid', paid: true, owed: 0 });
    expect(row({ nextDue: '2026-02-28', cycleStart: '2026-02-28' })).toMatchObject({ status: 'Due 28 Feb 2026', paid: false, owed: 6000 });
    expect(row({ nextDue: '2026-02-01', cycleStart: '2026-01-20' })).toMatchObject({ status: 'Late, due 1 Feb 2026 (8 days)', paid: false, owed: 1714 });
    expect(row({ nextDue: '2026-01-01', rentCredit: 1000 })).toMatchObject({ status: 'Late, due 1 Jan 2026', paid: false, owed: 11000 });
    expect(row({ rent: 0 })).toMatchObject({ status: 'No rent', paid: null, owed: 0 });
  });
  it('goes room by room and never drops anyone', () => {
    const people = [tenant({ name: 'Lost', roomId: 'gone' }), tenant({ name: 'C', roomId: 'r2' }), tenant({ name: 'B', bed: 'B' }), tenant({ name: 'A' })];
    expect(rentSheetRows(rooms, people, '2026-02-10').map((r) => `${r.room} ${r.name}`)).toEqual(['101 A', '101 B', '102 C', '- Lost']);
  });
  it('totals what is left and escapes names', () => {
    const html = rentSheetHtml('SP & Co', rentSheetRows(rooms, [tenant({ name: '<b>Arun' }), tenant({ nextDue: '2026-03-01' })], '2026-02-10'), '2026-02-10');
    expect(html).toContain('SP &amp; Co: rent for February 2026');
    expect(html).toContain('&lt;b&gt;Arun');
    expect(html).toContain('<b>₹6,000</b> to collect from 1 person.');
  });
});

describe('receipts', () => {
  const pay = (p: Partial<Payment>) => ({ id: 'abcdefg', tenantId: 't1', tenantName: 'Arun', roomNumber: '101', type: 'rent', amount: 6000, date: '2026-12-20', method: 'upi', note: '', createdAt: 1, ...p }) as Payment;
  const all = [pay({ id: 'm', type: 'maintenance', amount: 500 }), pay({ id: 'adv', type: 'advance', amount: 12000 }), pay({ rentFor: '20 Dec 2026 to 20 Jan 2027' }),
    pay({ id: 'x', createdAt: 2 }), pay({ id: 'y', tenantId: 't2' })];

  it('puts everything paid on joining on one receipt, under one number', () => {
    for (const from of all.slice(0, 3)) {
      const list = receiptPayments(from, all);
      expect(list.map((p) => p.id).sort()).toEqual(['abcdefg', 'adv', 'm']);
      expect(receiptNo(list)).toBe('20261220-ABCDE');
      expect(receiptHtml('SP Mansion', list)).toContain('₹18,500');
      expect(receiptHtml('SP Mansion', list)).toContain('₹12,000 refundable, ₹500 maintenance');
    }
    expect(receiptHtml('New name', [pay({ issuer: 'Old & Co' })])).toContain('<h1>Old &amp; Co</h1>');
    expect(receiptPayments(all[3], all)).toEqual([all[3]]);
    expect(receiptPayments(all[3], [])).toEqual([all[3]]);
  });
});

describe('shops and houses', () => {
  it('are let to one tenant and shown without a bed', () => {
    const shop = { id: 's1', kind: 'shop', number: 'Shop 1', capacity: 1 } as Room;
    const t = tenant({ roomId: 's1' });
    expect(freeBeds(shop, [])).toEqual(['A']);
    expect(freeBeds(shop, [t])).toEqual([]);
    expect(placeOf(shop, t)).toBe('Shop 1');
    expect(placeOf({ id: 'r1', number: '101' } as Room, t)).toBe('Room 101 · Bed A');
    expect(rentSheetRows([shop], [t], '2026-02-10')[0]).toMatchObject({ room: 'Shop 1', bed: '' });
  });
});

describe('what staff can see', () => {
  it('never includes money, notes or ID proofs', () => {
    const t = tenant({ notes: 'owes 500', documents: [{ id: 'd', name: 'a', path: 'p', contentType: 'image/jpeg', kind: 'government' }] });
    expect(Object.keys(toContact(t)).sort()).toEqual(['bed', 'emergencyName', 'emergencyPhone', 'id', 'name', 'organisation', 'phone', 'photo', 'roomId']);
    expect(Object.keys(toPlace({ id: 'r', number: '1', floor: 0, capacity: 1, defaultRent: 9000 } as Room)).sort()).toEqual(['buildingId', 'capacity', 'floor', 'id', 'kind', 'number']);
    expect(rentOwed(contactAsTenant(toContact(t)), '2030-01-01')).toBe(0);
  });
  it('writes only what changed, and settles', () => {
    const [a, b] = [tenant({ id: 'a' }), tenant({ id: 'b' })];
    // Firestore gives keys back in its own order.
    const stored = (t: Tenant) => Object.fromEntries(Object.entries(toContact(t)).reverse()) as ReturnType<typeof toContact>;
    expect(changes([a, b], [stored(a), stored(tenant({ id: 'gone' }))], toContact)).toEqual({ save: [toContact(b)], drop: ['gone'] });
    expect(changes([a, b], [stored(a), stored(b)], toContact)).toEqual({ save: [], drop: [] });
    expect(changes([{ ...a, phone: '1' }], [stored(a)], toContact).save).toHaveLength(1);
  });
});

describe('roles', () => {
  it('let co-owners change everyone but owners', () => {
    expect(rolesToGive('coowner', 'owner')).toEqual([]);
    expect(rolesToGive('coowner', 'staff')).not.toContain('owner');
    expect(rolesToGive('owner', 'owner')).toContain('blocked');
    for (const r of ['manager', 'staff', 'blocked'] as const) expect(rolesToGive(r, 'staff')).toEqual([]);
  });
});

describe('buildings and messages', () => {
  const buildings = [{ id: 'main', name: 'KS Complex' }, { id: 'b2', name: 'Gandhi Road' }];
  const rooms = [{ id: 'r1', number: '101', floor: 1 }, { id: 's1', number: 'Shop 1', kind: 'shop', floor: 0, buildingId: 'b2' }] as Room[];
  it('prints the mansion name for rooms and the building name for shops', () => {
    const s = { propertyName: 'SP Mansion', buildings };
    expect(rooms.map((r) => receiptName(s, r))).toEqual(['SP Mansion', 'Gandhi Road']);
  });
  it('picks the right people and fills in the message', () => {
    const floor = (f: number) => (f ? `Floor ${f}` : 'Ground floor');
    expect(audiences(buildings, rooms, floor).map((a) => a.label)).toEqual(['Everyone', 'Owes rent', 'KS Complex, floor 1', 'Gandhi Road, ground floor']);
    const t = tenant({ name: 'Arun $& K', phone: '98765 43210' });
    expect(inAudience('owes', t, rooms[0], '2026-01-20')).toBe(false);
    expect(inAudience('owes', t, rooms[0], '2026-02-01')).toBe(true);
    expect([inAudience('main/1', t, rooms[0], '2026-02-01'), inAudience('b2/0', t, rooms[0], '2026-02-01')]).toEqual([true, false]);
    expect(fillMessage('Hi {name}, {amount} for {Room}', t, rooms[0], '2026-02-01')).toBe('Hi Arun $& K, ₹6,000 for Room 101');
    expect([canMessage(t), canMessage(tenant({ phone: '12345' }))]).toEqual([true, false]);
  });
});
