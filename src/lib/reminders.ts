import { charge, nextDueDate } from './cycle';
import { addDays, daysBetween, toDate } from './dates';
import { rupees } from './money';
import type { ISODate, Room, Settings, Tenant } from './types';

export type Reminder = { at: Date; title: string; body: string };

/** iOS keeps only the next 64 scheduled notifications, so one digest a day is planned. */
const DAYS_AHEAD = 45;

function names(list: Tenant[], rooms: Map<string, Room>): string {
  const label = (t: Tenant) => `${t.name} (${rooms.get(t.roomId)?.number ?? '–'})`;
  const shown = list.slice(0, 3).map(label).join(', ');
  return list.length > 3 ? `${shown} and ${list.length - 3} more` : shown;
}

/** Late rent is repeated on days 1, 3 and 7, then weekly, so it does not become noise. */
const nagDay = (late: number) => late === 1 || late === 3 || (late > 0 && late % 7 === 0);

/**
 * Plans the coming weeks as if nobody pays. The plan is rebuilt whenever data changes,
 * so a recorded payment removes that tenant's reminders.
 */
export function planReminders(tenants: Tenant[], rooms: Room[], settings: Settings, now: Date, today: ISODate): Reminder[] {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const watched = tenants.filter((t) => t.status === 'active' && t.reminders && t.rent > 0);
  const plan: Reminder[] = [];

  for (let i = 0; i <= DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    const at = toDate(day);
    at.setHours(settings.remindHour, 0, 0, 0);
    if (at <= now) continue;

    const due: Tenant[] = [];
    const soon: Tenant[] = [];
    const late: Tenant[] = [];
    const dueNext = new Map<string, ISODate>();
    for (const t of watched) {
      // Later months matter too: with the app unopened, next month's rent still falls due.
      let next = t.nextDue;
      while (next < day) next = nextDueDate(t, next);
      dueNext.set(t.id, next);
      if (next === day) due.push(t);
      else if (settings.remindDaysBefore > 0 && daysBetween(day, next) === settings.remindDaysBefore) soon.push(t);
      else if (nagDay(daysBetween(t.nextDue, day))) late.push(t);
    }

    const total = (list: Tenant[]) => rupees(list.reduce((sum, t) => sum + charge(t, dueNext.get(t.id)!), 0));
    const lines: string[] = [];
    if (due.length) lines.push(`Today: ${names(due, byId)}`);
    if (late.length) lines.push(`Overdue: ${names(late, byId)}`);
    if (soon.length) {
      const n = settings.remindDaysBefore;
      lines.push(`In ${n} day${n === 1 ? '' : 's'}: ${names(soon, byId)}`);
    }
    if (!lines.length) continue;

    const title = due.length
      ? `Rent due today · ${total(due)}`
      : late.length
        ? `Rent overdue from ${late.length} tenant${late.length === 1 ? '' : 's'}`
        : `Rent coming up · ${total(soon)}`;
    plan.push({ at, title, body: lines.join('\n') });
  }
  return plan;
}
