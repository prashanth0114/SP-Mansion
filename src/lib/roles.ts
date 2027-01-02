import type { Role } from './types';

/** firestore.rules and storage.rules enforce the same split. Change them together. */
export const isOffice = (role: Role) => role === 'owner' || role === 'coowner' || role === 'manager';
export const isBoss = (role: Role) => role === 'owner' || role === 'coowner';

export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', coowner: 'Co-owner', manager: 'Manager', staff: 'Staff', blocked: 'No access' };

/** The roles `me` may give to someone who is `target` now. Empty when they may not touch them. */
export function rolesToGive(me: Role, target: Role): Role[] {
  if (me === 'owner') return ['staff', 'manager', 'coowner', 'owner', 'blocked'];
  if (me === 'coowner' && target !== 'owner') return ['staff', 'manager', 'coowner', 'blocked'];
  return [];
}
