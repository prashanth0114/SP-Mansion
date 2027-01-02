import { formatDate } from './dates';
import { rupees } from './money';
import { esc } from './rent-sheet';
import type { Payment, PaymentType, PayMethod } from './types';

const LINES: Partial<Record<PaymentType, string>> = {
  rent: 'Rent', eb: 'Electricity', advance: 'Advance (refundable)', maintenance: 'Maintenance', other: 'Other',
};
const METHOD: Record<PayMethod, string> = { upi: 'UPI', cash: 'Cash', bank: 'Bank transfer' };

/** Money received gets a receipt. Refunds and deductions do not. */
export const hasReceipt = (p: Payment) => p.type in LINES;

/** Payments taken together on joining share one moment, and so one receipt. */
export function receiptPayments(p: Payment, all: Payment[]): Payment[] {
  const together = all.filter((x) => x.tenantId === p.tenantId && x.createdAt === p.createdAt && hasReceipt(x));
  return together.some((x) => x.id === p.id) ? together : [p];
}

const ORDER = Object.keys(LINES);
const sorted = (list: Payment[]) => [...list].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));

/** Always the same for the same payment, so a second copy carries the same number. */
export const receiptNo = (list: Payment[]) => {
  const p = sorted(list)[0];
  return `${p.date.replace(/-/g, '')}-${p.id.slice(0, 5).toUpperCase()}`;
};

type Line = { label: string; small: string; amount: number };

/** Advance and maintenance taken together are shown as one amount, with what comes back spelled out. */
function toLines(list: Payment[]): Line[] {
  const [advance, maintenance] = [list.find((x) => x.type === 'advance'), list.find((x) => x.type === 'maintenance')];
  const both = Boolean(advance && maintenance);
  return list.filter((x) => !(both && x === maintenance)).map((x) => (both && x === advance
    ? { label: 'Advance (including maintenance charge)', small: `${rupees(advance!.amount)} refundable, ${rupees(maintenance!.amount)} maintenance`, amount: advance!.amount + maintenance!.amount }
    : { label: LINES[x.type]!, small: x.rentFor ?? '', amount: x.amount }));
}

export function receiptHtml(property: string, list: Payment[]): string {
  const lines = sorted(list);
  const p = lines[0];
  const notes = [...new Set(lines.map((x) => x.note).filter(Boolean))];
  const fact = (label: string, value: string) => `<tr><th>${label}</th><td>${esc(value)}</td></tr>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt ${receiptNo(list)}</title>
<style>
@page { size: A5 portrait; margin: 32px; }
* { box-sizing: border-box; }
body { margin: 0; font: 12px/1.4 Roboto, "Helvetica Neue", Arial, sans-serif; color: #111; }
h1 { font-size: 20px; margin: 0; overflow-wrap: anywhere; }
.sub { margin: 2px 0 18px; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-weight: normal; color: #444; }
.facts { margin-bottom: 18px; }
.facts th { width: 32%; padding: 3px 0; vertical-align: top; }
.facts td { padding: 3px 0; font-weight: bold; overflow-wrap: anywhere; }
.items td { padding: 9px 0; border-top: 1px solid #aaa; vertical-align: top; }
.items small { display: block; font-size: 11px; color: #444; }
.items .num { text-align: right; white-space: nowrap; padding-left: 12px; }
.items .total td { border-top: 1.5px solid #111; font-size: 16px; font-weight: bold; }
.sign { margin: 56px 0 0 auto; width: 45%; border-top: 1px solid #111; padding-top: 5px; text-align: center; }
</style></head><body>
<h1>${esc(p.issuer || property)}</h1>
<p class="sub">Payment receipt</p>
<table class="facts">
${fact('Receipt no.', receiptNo(list))}
${fact('Date', formatDate(p.date))}
${fact('Received from', p.tenantName)}
${fact('Room or property', p.roomNumber)}
${fact('Paid by', METHOD[p.method])}
${notes.length ? fact('Note', notes.join(', ')) : ''}
</table>
<table class="items">
${toLines(lines).map((x) => `<tr><td>${x.label}${x.small ? `<small>${esc(x.small)}</small>` : ''}</td><td class="num">${rupees(x.amount)}</td></tr>`).join('\n')}
<tr class="total"><td>Total received</td><td class="num">${rupees(lines.reduce((n, x) => n + x.amount, 0))}</td></tr>
</table>
<p class="sign">Received by</p>
</body></html>`;
}
