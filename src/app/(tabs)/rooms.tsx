import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useOffice } from '@/lib/auth';
import { buildingIdOf, isProperty } from '@/lib/beds';
import { friendlyError } from '@/lib/errors';
import { rentOwed } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { exportPdf } from '@/lib/pdf';
import { rentSheetHtml, rentSheetRows, rentSheetTitle } from '@/lib/rent-sheet';
import { useStore } from '@/lib/store';
import type { Room } from '@/lib/types';
import { floorName, RoomWindow, type PaneState } from '@/ui/facade';
import { Card, Empty, IconButton, IconTile, Pill, Press, Rise, Row, Txt } from '@/ui/kit';
import { KIND } from '@/ui/place';
import { TabPage } from '@/ui/tab-page';
import { RentPill } from '@/ui/tenant-bits';
import { useToast } from '@/ui/toast';

export default function Rooms() {
  const { ready, rooms, active, now, settings } = useStore();
  const toast = useToast();
  const office = useOffice();
  const [exporting, setExporting] = useState(false);
  const exportSheet = () => {
    if (exporting) return;
    setExporting(true);
    exportPdf(rentSheetHtml(settings.propertyName, rentSheetRows(rooms, active, now), now), rentSheetTitle(now))
      .catch((e) => toast(friendlyError(e), 'bad'))
      .finally(() => setExporting(false));
  };
  const buildings = settings.buildings.map((b) => ({ ...b, rooms: rooms.filter((r) => buildingIdOf(r) === b.id) })).filter((b) => b.rooms.length > 0);
  const add = () => router.push('/room/form');
  let i = 0;

  const bedroom = (room: Room) => {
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
              {office ? <Txt v="small" tone="sub" numberOfLines={1}>{rupees(living.reduce((sum, t) => sum + t.rent, 0))}</Txt> : null}
            </View>
          </Card>
        </Press>
      </Rise>
    );
  };
  const property = (r: Room, n: number, list: Room[]) => {
    const t = active.find((x) => x.roomId === r.id);
    return (
      <Row key={r.id} last={n === list.length - 1} left={<IconTile icon={KIND[r.kind!].icon} />} title={r.number}
        sub={!t ? KIND[r.kind!].label : office ? `${t.name} · ${rupees(t.rent)}` : t.name}
        right={!t ? <Pill label="Vacant" tone="sub" /> : office ? <RentPill tenant={t} now={now} /> : undefined}
        onPress={() => router.push({ pathname: '/room/[id]', params: { id: r.id } })} />
    );
  };

  return (
    <TabPage title="Rooms" right={office ? (
      <View style={s.actions}>
        {ready && active.length > 0 ? (
          <IconButton icon={exporting ? 'timer-sand' : 'file-pdf-box'} label="Export rent sheet as PDF" onPress={exportSheet} />
        ) : null}
        <IconButton icon="plus" label="Add property" onPress={add} />
      </View>
    ) : undefined}>
      {rooms.length === 0 ? (
        office
          ? <Empty icon="door" title="No rooms yet" text="Add each mansion room, shop and house once, with its floor and EB meter reading." action="Add property" onAction={add} />
          : <Empty icon="door" title="Nothing here yet" text="Rooms appear here once the owner’s phone has shared them." />
      ) : buildings.map((b) => (
        <View key={b.id} style={{ marginBottom: 10 }}>
          <Txt v="h2" accessibilityRole="header" style={{ marginBottom: 12 }}>{b.name}</Txt>
          {[...new Set(b.rooms.map((r) => r.floor))].map((f) => {
            const here = b.rooms.filter((r) => r.floor === f);
            const [beds, whole] = [here.filter((r) => !isProperty(r)), here.filter(isProperty)];
            return (
              <View key={f} style={{ marginBottom: 20 }}>
                <Txt v="strong" tone="sub" style={{ marginBottom: 10 }}>{floorName(f)}</Txt>
                {beds.length ? <View style={s.grid}>{beds.map(bedroom)}</View> : null}
                {whole.length ? <Card style={{ paddingVertical: 4, marginTop: beds.length ? 10 : 0 }}>{whole.map(property)}</Card> : null}
              </View>
            );
          })}
        </View>
      ))}
    </TabPage>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 10 },
  cell: { width: '50%', paddingHorizontal: 5 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13 },
});
