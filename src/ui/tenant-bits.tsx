import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { relativeDue } from '@/lib/dates';
import { useFileUrl } from '@/lib/files';
import { rentStatus } from '@/lib/ledger';
import type { ISODate, Tenant } from '@/lib/types';

import { Pill, Txt } from './kit';
import { useColors } from './theme';

export function Avatar({ name, path, uri, size = 46 }: { name: string; path?: string; uri?: string; size?: number }) {
  const c = useColors();
  const url = useFileUrl(uri ? undefined : path);
  const source = uri ?? url;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  // The window arch again: every person sits in one.
  const shape = { width: size, height: size * 1.08, borderTopLeftRadius: size / 2, borderTopRightRadius: size / 2, borderBottomLeftRadius: size / 5, borderBottomRightRadius: size / 5 };
  return (
    <View style={[s.avatar, shape, { backgroundColor: c.warnBg }]}>
      <Txt v="strong" color={c.warn} style={{ fontSize: size * 0.34, lineHeight: size * 0.46 }}>{initials || '?'}</Txt>
      {source ? <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} /> : null}
    </View>
  );
}

export function RentPill({ tenant, now }: { tenant: Tenant; now: ISODate }) {
  if (tenant.status === 'vacated') return <Pill label="Vacated" tone="sub" />;
  if (tenant.rent <= 0) return <Pill label="No rent" tone="sub" />;
  const st = rentStatus(tenant, now);
  if (st === 'paid') return <Pill label="Paid" tone="good" />;
  return <Pill label={relativeDue(tenant.nextDue, now)} tone={st === 'overdue' ? 'bad' : 'warn'} />;
}

const s = StyleSheet.create({ avatar: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' } });
