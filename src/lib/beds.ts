import type { Room, Tenant } from './types';

export const bedLetters = (capacity: number) => Array.from({ length: capacity }, (_, i) => String.fromCharCode(65 + i));

/** Beds still open in a room, ignoring the person being edited. */
export function freeBeds(room: Room | undefined, active: Tenant[], except?: string): string[] {
  if (!room) return [];
  const taken = new Set(active.filter((t) => t.roomId === room.id && t.id !== except).map((t) => t.bed));
  return bedLetters(room.capacity).filter((b) => !taken.has(b));
}
