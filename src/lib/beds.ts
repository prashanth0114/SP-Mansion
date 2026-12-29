import type { Room, Tenant } from './types';

export const bedLetters = (capacity: number) => Array.from({ length: capacity }, (_, i) => String.fromCharCode(65 + i));

/** Beds still open in a room, ignoring the person being edited. */
export function freeBeds(room: Room | undefined, active: Tenant[], except?: string): string[] {
  if (!room) return [];
  const taken = new Set(active.filter((t) => t.roomId === room.id && t.id !== except).map((t) => t.bed));
  return bedLetters(room.capacity).filter((b) => !taken.has(b));
}

/** A shop or house is let whole: one tenant, no beds. Inside the app it is a room with a single bed. */
export const isProperty = (room: Room | undefined) => Boolean(room?.kind && room.kind !== 'room');

export const placeName = (room: Room | undefined) => (!room ? 'Room –' : isProperty(room) ? room.number : `Room ${room.number}`);

/** "Room 101 · Bed A", or just "Shop 1". */
export const placeOf = (room: Room | undefined, t: Pick<Tenant, 'bed'>) => (isProperty(room) ? placeName(room) : `${placeName(room)} · Bed ${t.bed}`);
