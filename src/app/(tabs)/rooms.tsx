import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { rentOwed } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { useStore } from '@/lib/store';
import { floorName, RoomWindow, type PaneState } from '@/ui/facade';
import { Card, Empty, IconButton, Press, Rise, Txt } from '@/ui/kit';
import { TabPage } from '@/ui/tab-page';

export default function Rooms() {
  const { rooms, active, now } = useStore();
  const floors = [...new Set(rooms.map((r) => r.floor))];
  let i = 0;
  return (
    <TabPage title="Rooms" right={<IconButton icon="plus" label="Add room" onPress={() => router.push('/room/form')} />}>
      {rooms.length === 0 ? (
        <Empty icon="door" title="No rooms yet" text="Add each room once with its number, beds and EB meter reading." action="Add room" onAction={() => router.push('/room/form')} />
      ) : floors.map((f) => (
        <View key={f} style={{ marginBottom: 22 }}>
          <Txt v="strong" tone="sub" style={{ marginBottom: 10 }}>{floorName(f)}</Txt>
          <View style={s.grid}>
            {rooms.filter((r) => r.floor === f).map((room) => {
              const living = active.filter((t) => t.roomId === room.id);
              const states = living.map<PaneState>((t) => (t.nextDue < now && rentOwed(t, now) > 0 ? 'late' : 'lit'));
              const free = room.capacity - living.length;
              const n = i++;
              return (
                <Rise key={room.id} i={n} style={s.cell}>
                  <Press onPress={() => router.push({ pathname: '/room/[id]', params: { id: room.id } })} accessibilityLabel={`Room ${room.number}, ${free} beds free`}>
                    <Card style={s.card}>
                      <RoomWindow capacity={room.capacity} states={states} width={50} index={n} />
                      <View style={{ flex: 1 }}>
                        <Txt v="h2" numberOfLines={1}>{room.number}</Txt>
                        <Txt v="small" tone={free > 0 ? 'good' : 'sub'} numberOfLines={1}>{free > 0 ? `${free} free` : 'Full'}</Txt>
                        <Txt v="small" tone="sub" numberOfLines={1}>{rupees(living.reduce((sum, t) => sum + t.rent, 0))}</Txt>
                      </View>
                    </Card>
                  </Press>
                </Rise>
              );
            })}
          </View>
        </View>
      ))}
    </TabPage>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 10 },
  cell: { width: '50%', paddingHorizontal: 5 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13 },
});
