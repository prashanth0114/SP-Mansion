import { isProperty } from './beds';
import { partDays } from './cycle';
import { addDays, addMonths, formatDate, monthKey, monthLong } from './dates';
import { rentOwed } from './ledger';
import { rupees } from './money';
import type { ISODate, Room, Tenant } from './types';

export type SheetRow = {
  room: string;
  bed: string;
  name: string;
  phone: string;
  rent: number;
  /** Rent still unpaid for this month and any before it. */
  owed: number;
  status: string;
  /** null when the person pays no rent, so there is nothing to tick. */
  paid: boolean | null;
};

/** Everyone staying now, in room order. Rent due later this month counts as unpaid. */
export function rentSheetRows(rooms: Room[], active: Tenant[], now: ISODate): SheetRow[] {
  const monthEnd = addDays(addMonths(now, 1, 1), -1);
  const order = new Map(rooms.map((r, i) => [r.id, i]));
  // Rooms arrive in floor order with shops and houses last.
  const place = (t: Tenant) => order.get(t.roomId) ?? rooms.length;
  return [...active]
    .sort((a, b) => place(a) - place(b) || a.bed.localeCompare(b.bed) || a.name.localeCompare(b.name))
    .map((t) => {
      const owed = rentOwed(t, monthEnd);
      const days = partDays(t, t.nextDue);
      const due = `${t.nextDue < now ? 'Late, due' : 'Due'} ${formatDate(t.nextDue)}${days ? ` (${days} days)` : ''}`;
      return {
        room: rooms[place(t)]?.number ?? '-',
        bed: isProperty(rooms[place(t)]) ? '' : t.bed,
        name: t.name,
        phone: t.phone,
        rent: t.rent,
        owed,
        status: t.rent <= 0 ? 'No rent' : owed === 0 ? 'Paid' : due,
        paid: t.rent <= 0 ? null : owed === 0,
      };
    });
}

export const rentSheetTitle = (now: ISODate) => `Rent sheet ${monthLong(monthKey(now))}`;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c]);

const box = (ticked: boolean) =>
  `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#111"><rect x="1" y="1" width="16" height="16" rx="2" stroke-width="1.4"/>${
    ticked ? '<path d="M4.5 9.5l3 3 6-7" stroke-width="2.2"/>' : ''}</svg>`;

/** A4 page for printing. Black on white, so it survives any printer and photocopies. */
export function rentSheetHtml(property: string, rows: SheetRow[], now: ISODate): string {
  const unpaid = rows.filter((r) => r.owed > 0);
  const total = unpaid.reduce((sum, r) => sum + r.owed, 0);
  const body = rows.map((r) => `<tr>
<td class="room">${esc(r.room)} <small>${esc(r.bed)}</small></td>
<td>${esc(r.name)}</td>
<td class="nowrap">${esc(r.phone)}</td>
<td class="num">${rupees(r.rent)}</td>
<td>${esc(r.status)}${r.owed > 0 && r.owed !== r.rent ? `<br><b>${rupees(r.owed)} to collect</b>` : ''}</td>
<td class="tick">${r.paid === null ? '-' : box(r.paid)}</td>
</tr>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(rentSheetTitle(now))}</title>
<style>
@page { size: A4 portrait; margin: 32px; }
* { box-sizing: border-box; }
body { margin: 0; font: 12px/1.35 Roboto, "Helvetica Neue", Arial, sans-serif; color: #111; }
h1 { font-size: 20px; margin: 0; }
p { margin: 3px 0 14px; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th { text-align: left; font-size: 11px; border-bottom: 1.5px solid #111; padding: 6px; }
td { border-bottom: 1px solid #aaa; padding: 8px 6px; vertical-align: middle; overflow-wrap: anywhere; }
small { font-size: 11px; color: #444; }
.room { font-weight: bold; }
.nowrap { white-space: nowrap; }
.num { text-align: right; white-space: nowrap; }
.tick { text-align: center; }
svg { display: block; margin: auto; }
</style></head><body>
<h1>${esc(property)}: rent for ${monthLong(monthKey(now))}</h1>
<p>As of ${formatDate(now)}. ${unpaid.length
    ? `<b>${rupees(total)}</b> to collect from ${unpaid.length} ${unpaid.length === 1 ? 'person' : 'people'}.`
    : 'Nothing left to collect this month.'}</p>
<table>
<colgroup><col style="width:13%"><col style="width:25%"><col style="width:19%"><col style="width:13%"><col style="width:22%"><col style="width:8%"></colgroup>
<thead><tr><th>Room</th><th>Name</th><th>Phone</th><th class="num">Rent</th><th>Status</th><th class="tick">Paid</th></tr></thead>
<tbody>
${body}
</tbody></table>
</body></html>`;
}
