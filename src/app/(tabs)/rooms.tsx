import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isProperty } from '@/lib/beds';
import { friendlyError } from '@/lib/errors';
import { rentOwed } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { exportPdf } from '@/lib/pdf';
import { rentSheetHtml, rentSheetRows, rentSheetTitle } from '@/lib/rent-sheet';
import { useStore } from '@/lib/store';
import { floorName, RoomWindow, type PaneState } from '@/ui/facade';
import { Button, Card, Empty, IconButton, IconTile, Pill, Press, Rise, Row, Section, Txt } from '@/ui/kit';
import { KIND } from '@/ui/place';
import { TabPage } from '@/ui/tab-page';
import { RentPill } from '@/ui/tenant-bits';
import { useToast } from '@/ui/toast';

export default function Rooms() {
  const { ready, rooms, active, now, settings } = useStore();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const exportSheet = () => {
    if (exporting) return;
    setExporting(true);
    exportPdf(rentSheetHtml(settings.propertyName, rentSheetRows(rooms, active, now), now), rentSheetTitle(now))
      .catch((e) => toast(friendlyError(e), 'bad'))
      .finally(() => setExporting(false));
  };
  const hostel = rooms.filter((r) => !isProperty(r));
  const properties = rooms.filter(isProperty);
  const addProperty = () => router.push({ pathname: '/room/form', params: { kind: 'shop' } });
  const floors = [...new Set(hostel.map((r) => r.floor))];
  let i = 0;
  return (
    <TabPage title="Rooms" right={
      <View style={s.actions}>
        {ready && active.length > 0 ? (
          <IconButton icon={exporting ? 'timer-sand' : 'file-pdf-box'} label="Export rent sheet as PDF" onPress={exportSheet} />
        ) : null}
        <IconButton icon="plus" label="Add room" onPress={() => router.push('/room/form')} />
      </View>
    }>
      {hostel.length === 0 ? (
        <Empty icon="door" title="No rooms yet" text="Add each room once with its number, beds and EB meter reading." action="Add room" onAction={() => router.push('/room/form')} />
      ) : floors.map((f) => (
        <View key={f} style={{ marginBottom: 22 }}>
          <Txt v="strong" tone="sub" style={{ marginBottom: 10 }}>{floorName(f)}</Txt>
          <View style={s.grid}>
            {hostel.filter((r) => r.floor === f).map((room) => {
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
      {ready ? <Section title="Shops and houses" action={properties.length ? 'Add' : undefined} onAction={addProperty} /> : null}
      {properties.length === 0 ? (
        <Card>
          <Txt tone="sub">Collect rent from a shop or house too. Each has one tenant and its own EB meter.</Txt>
          <Button kind="quiet" icon="storefront-outline" label="Add shop or house" style={{ marginTop: 12 }} onPress={addProperty} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {properties.map((r, i) => {
            const t = active.find((x) => x.roomId === r.id);
            return (
              <Row key={r.id} last={i === properties.length - 1} left={<IconTile icon={KIND[r.kind!].icon} />} title={r.number} sub={t ? `${t.name} · ${rupees(t.rent)}` : 'Vacant'}
                right={t ? <RentPill tenant={t} now={now} /> : <Pill label="Vacant" tone="sub" />} onPress={() => router.push({ pathname: '/room/[id]', params: { id: r.id } })} />
            );
          })}
        </Card>
      )}
    </TabPage>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 10 },
  cell: { width: '50%', paddingHorizontal: 5 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13 },
});
