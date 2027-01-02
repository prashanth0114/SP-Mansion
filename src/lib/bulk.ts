import { buildingIdOf, placeName } from './beds';
import { digits } from './contact-digits';
import { rentOwed } from './ledger';
import { rupees } from './money';
import type { Building, ISODate, Room, Tenant } from './types';

export type Audience = { value: string; label: string };

/** Everyone, those who owe rent, then each floor. The building is named only when there are several. */
export function audiences(buildings: Building[], rooms: Room[], floorName: (f: number) => string): Audience[] {
  const floors = new Map<string, string>();
  for (const r of rooms) {
    const id = buildingIdOf(r);
    const name = buildings.length > 1 ? `${buildings.find((b) => b.id === id)?.name ?? buildings[0].name}, ` : '';
    floors.set(`${id}/${r.floor}`, `${name}${name ? floorName(r.floor).toLowerCase() : floorName(r.floor)}`);
  }
  return [{ value: 'all', label: 'Everyone' }, { value: 'owes', label: 'Owes rent' }, ...[...floors].map(([value, label]) => ({ value, label }))];
}

export function inAudience(audience: string, t: Tenant, room: Room | undefined, now: ISODate): boolean {
  if (audience === 'all') return true;
  if (audience === 'owes') return rentOwed(t, now) > 0;
  return room !== undefined && `${buildingIdOf(room)}/${room.floor}` === audience;
}

/** A shop may have a landline or a typo saved; WhatsApp needs a full mobile number. */
export const canMessage = (t: Tenant) => digits(t.phone).length >= 10;

export function fillMessage(text: string, t: Tenant, room: Room | undefined, now: ISODate): string {
  return text
    .replace(/\{name\}/gi, () => t.name)
    .replace(/\{room\}/gi, () => placeName(room))
    .replace(/\{amount\}/gi, () => rupees(rentOwed(t, now)));
}
