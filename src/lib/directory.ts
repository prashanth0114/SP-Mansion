import type { Room, Settings, Tenant } from './types';

/**
 * What staff can see. Firestore can hide a whole document but not one field of it, so names and
 * phone numbers are copied out of the full records into documents that hold nothing about money.
 */
export type Contact = Pick<Tenant, 'id' | 'name' | 'phone' | 'bed' | 'roomId' | 'organisation' | 'emergencyName' | 'emergencyPhone' | 'photo'>;
export type Place = Pick<Room, 'id' | 'kind' | 'number' | 'floor' | 'capacity' | 'buildingId'>;
export type PublicSettings = Pick<Settings, 'propertyName' | 'buildings'>;

const photo = (p: Tenant['photo'] | undefined) => (p ? { id: p.id, name: p.name, path: p.path, contentType: p.contentType } : null);

export const toContact = (t: Contact): Contact => ({
  id: t.id, name: t.name, phone: t.phone, bed: t.bed, roomId: t.roomId, organisation: t.organisation ?? '',
  emergencyName: t.emergencyName ?? '', emergencyPhone: t.emergencyPhone ?? '', photo: photo(t.photo),
});
export const toPlace = (r: Place): Place => ({
  id: r.id, kind: r.kind ?? 'room', number: r.number, floor: r.floor, capacity: r.capacity, buildingId: r.buildingId ?? 'main',
});
export const toPublic = (s: PublicSettings): PublicSettings => ({
  propertyName: s.propertyName, buildings: s.buildings.map((b) => ({ id: b.id, name: b.name })),
});

/** What to write and delete so that `have` becomes `want`. */
export function changes<T extends { id: string }>(want: T[], have: T[], clean: (x: T) => T): { save: T[]; drop: string[] } {
  const now = new Map(have.map((x) => [x.id, JSON.stringify(clean(x))]));
  const save = want.map(clean).filter((x) => now.get(x.id) !== JSON.stringify(x));
  const ids = new Set(want.map((x) => x.id));
  return { save, drop: have.map((x) => x.id).filter((id) => !ids.has(id)) };
}

/** The app's screens expect full records. For staff the money fields are empty and never shown. */
export const contactAsTenant = (c: Contact): Tenant => ({
  ...toContact(c), idType: 'work', notes: '', documents: [], rent: 0, advance: 0, advanceHeld: 0, maintenance: 0, maintenanceDue: 0,
  joinDate: '', vacatedDate: null, status: 'active', cycleStart: '9999-01-01', nextDue: '9999-01-01', rentCredit: 0, ebDue: 0, reminders: false,
});
export const placeAsRoom = (p: Place): Room => ({ ...toPlace(p), defaultRent: 0, ebMeterNo: '', lastReading: 0, lastReadingDate: '', notes: '' });
