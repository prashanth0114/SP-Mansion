import type { RoomKind } from '@/lib/types';

import type { Option } from './form';
import type { IconName } from './kit';

export const KIND: Record<RoomKind, { label: string; group: string; icon: IconName }> = {
  room: { label: 'Mansion room', group: 'Mansion', icon: 'door' },
  shop: { label: 'Commercial shop', group: 'Commercial shops', icon: 'storefront-outline' },
  house: { label: 'House', group: 'Houses', icon: 'home-outline' },
  other: { label: 'Other', group: 'Others', icon: 'office-building-outline' },
};
export const KIND_ORDER: RoomKind[] = ['room', 'shop', 'house', 'other'];
export const KIND_OPTIONS: Option<RoomKind>[] = KIND_ORDER.map((value) => ({ value, label: KIND[value].label, icon: KIND[value].icon }));
