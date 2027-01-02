import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useOffice } from '@/lib/auth';
import { placeOf } from '@/lib/beds';
import { digits } from '@/lib/contact';
import { rentOwed } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Choice, type Option } from '@/ui/form';
import { Card, Empty, Icon, IconButton, Press, Rise, Txt } from '@/ui/kit';
import { TabPage } from '@/ui/tab-page';
import { Avatar, RentPill } from '@/ui/tenant-bits';
import { font, useColors } from '@/ui/theme';

type Filter = 'active' | 'due' | 'vacated';

export default function People() {
  const c = useColors();
  const office = useOffice();
  const { tenants, rooms, now } = useStore();
  const params = useLocalSearchParams<{ filter?: Filter; at?: string }>();
  const [picked, setPicked] = useState<{ from?: string; value: Filter }>({ value: 'active' });
  const [text, setText] = useState('');
  // A link from Home chooses the filter once; tapping a chip then takes over.
  const filter = !office ? 'active' : params.filter && picked.from !== params.at ? params.filter : picked.value;

  const owes = (id: string) => {
    const t = tenants.find((x) => x.id === id)!;
    return rentOwed(t, now) + (t.status === 'active' ? Math.max(0, t.ebDue) + Math.max(0, t.maintenanceDue) : 0);
  };
  const groups: Record<Filter, typeof tenants> = {
    active: tenants.filter((t) => t.status === 'active'),
    due: tenants.filter((t) => t.status === 'active' && owes(t.id) > 0),
    vacated: tenants.filter((t) => t.status === 'vacated'),
  };
  const options: Option<Filter>[] = [
    { value: 'active', label: `Staying ${groups.active.length}` },
    { value: 'due', label: `Owes ${groups.due.length}` },
    { value: 'vacated', label: `Vacated ${groups.vacated.length}` },
  ];
  const roomNo = (id: string) => rooms.find((r) => r.id === id)?.number ?? '–';
  const q = text.trim().toLowerCase();
  const list = groups[filter].filter((t) =>
    !q || t.name.toLowerCase().includes(q) || roomNo(t.roomId).toLowerCase().includes(q) || t.organisation.toLowerCase().includes(q) ||
    (digits(q).length > 0 && digits(t.phone).includes(digits(q))));

  return (
    <TabPage title="People" right={office ? (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <IconButton icon="whatsapp" label="Message on WhatsApp" onPress={() => router.push({ pathname: '/message', params: { to: filter === 'due' ? 'owes' : 'all' } })} />
        <IconButton icon="account-plus-outline" label="Add person" onPress={() => router.push('/tenant/form')} />
      </View>
    ) : undefined}>
      <View style={[s.search, { backgroundColor: c.card, borderColor: c.line }]}>
        <Icon name="magnify" color={c.sub} />
        <TextInput value={text} onChangeText={setText} placeholder="Name, phone, room or shop" placeholderTextColor={c.sub} accessibilityLabel="Search people"
          style={[{ flex: 1, minWidth: 0, height: 50, fontFamily: font.medium, fontSize: 16, color: c.ink }, { outlineStyle: 'none' } as object]} />
        {text ? <Press onPress={() => setText('')} accessibilityLabel="Clear search" hitSlop={10}><Icon name="close-circle" size={19} color={c.sub} /></Press> : null}
      </View>
      {!office ? <View style={{ height: 14 }} /> : <View style={{ marginVertical: 14 }}><Choice scroll options={options} value={filter} onChange={(value) => setPicked({ from: params.at, value })} /></View>}
      {list.length === 0 ? (
        q ? <Empty icon="account-search-outline" title="No match" text={`Nobody here matches “${text.trim()}”.`} />
          : !office ? <Empty icon="account-outline" title="Nobody added yet" text="People appear here once they are added." />
          : filter === 'active' ? <Empty icon="account-plus-outline" title="Nobody added yet" text="Add a person with their room, rent, photo and ID proofs." action="Add person" onAction={() => router.push('/tenant/form')} />
          : filter === 'due' ? <Empty icon="check" title="All settled" text="Nobody owes anything right now." />
          : <Empty icon="door-open" title="No one has vacated" text="People you mark as vacated stay here with their records." />
      ) : list.map((t, i) => (
        <Rise key={t.id} i={i} style={{ marginBottom: 10 }}>
          <Press onPress={() => router.push({ pathname: '/tenant/[id]', params: { id: t.id } })}>
            <Card style={s.card}>
              <Avatar name={t.name} path={t.photo?.path} size={50} />
              <View style={{ flex: 1, gap: 1 }}>
                <Txt v="strong" numberOfLines={1}>{t.name}</Txt>
                <Txt v="small" tone="sub" numberOfLines={1}>{placeOf(rooms.find((r) => r.id === t.roomId), t)}{t.organisation ? ` · ${t.organisation}` : ''}</Txt>
              </View>
              {office ? <View style={{ alignItems: 'flex-end', gap: 5 }}>
                <Txt v="strong">{rupees(filter === 'due' ? owes(t.id) : t.rent)}</Txt>
                <RentPill tenant={t} now={now} />
              </View> : <Icon name="chevron-right" color={c.sub} />}
            </Card>
          </Press>
        </Rise>
      ))}
    </TabPage>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 17, borderWidth: 1, paddingHorizontal: 15 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 13 },
});
