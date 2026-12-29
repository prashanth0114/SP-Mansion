import type { RoomKind } from '@/lib/types';

import type { Option } from './form';
import type { IconName } from './kit';

export const KIND: Record<RoomKind, { label: string; icon: IconName }> = {
  room: { label: 'Room', icon: 'door' },
  shop: { label: 'Shop', icon: 'storefront-outline' },
  house: { label: 'House', icon: 'home-outline' },
  other: { label: 'Other', icon: 'office-building-outline' },
};
export const PROPERTY_KINDS: Option<RoomKind>[] = (['shop', 'house', 'other'] as const).map((value) => ({ value, ...KIND[value] }));
