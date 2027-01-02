import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { formatDate } from '@/lib/dates';
import { deleteReading, deleteRoom } from '@/lib/db';
import { rentOwed } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { useBoss, useOffice } from '@/lib/auth';
import { useRoom, useRoomReadings, useStore } from '@/lib/store';
import { bedLetters, buildingOf, isProperty, placeName } from '@/lib/beds';
import type { Room } from '@/lib/types';
import { confirm } from '@/ui/confirm';
import { floorName, RoomWindow, type PaneState } from '@/ui/facade';
import { useSave } from '@/ui/form';
import { Button, Card, Empty, goBack, IconButton, IconTile, Page, Rise, Row, Section, Txt } from '@/ui/kit';
import { StaffRoom } from '@/ui/staff-view';
import { KIND } from '@/ui/place';
import { Avatar, RentPill } from '@/ui/tenant-bits';
import { useColors } from '@/ui/theme';

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useRoom(id);
  const office = useOffice();
  if (!room) return <Page title="Room"><Empty icon="door" title="Room not found" text="It may have been deleted." /></Page>;
  return office ? <FullRoom room={room} /> : <StaffRoom room={room} />;
}

function FullRoom({ room }: { room: Room }) {
  const c = useColors();
  const { id } = room;
  const { active, now, settings } = useStore();
  const readings = useRoomReadings(id);
  const boss = useBoss();
  const { run } = useSave();

  const living = active.filter((t) => t.roomId === id);
  const states = living.map<PaneState>((t) => (t.nextDue < now && rentOwed(t, now) > 0 ? 'late' : 'lit'));
  const property = isProperty(room);
  const letters = [...new Set([...bedLetters(room.capacity), ...living.map((t) => t.bed)])].sort();

  return (
    <Page title={placeName(room)} right={<IconButton icon="pencil-outline" label="Edit" onPress={() => router.push({ pathname: '/room/form', params: { id } })} />}>
      <Rise>
        <Card style={s.head}>
          {property ? <IconTile icon={KIND[room.kind!].icon} /> : <RoomWindow capacity={room.capacity} states={states} width={84} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="h2">{property ? (living.length ? 'Rented' : 'Vacant') : `${living.length} of ${room.capacity} beds taken`}</Txt>
            <Txt tone="sub">{[property ? KIND[room.kind!].label : '', floorName(room.floor)].filter(Boolean).join(' · ')}</Txt>
            <Txt tone="sub">{buildingOf(settings.buildings, room).name}</Txt>
            <Txt tone="sub">{rupees(property && !living.length ? room.defaultRent : living.reduce((n, t) => n + t.rent, 0))} rent a month</Txt>
            {room.notes ? <Txt v="small" tone="sub">{room.notes}</Txt> : null}
          </View>
        </Card>
      </Rise>

      <Section title={property ? 'Tenant' : 'Beds'} />
      <Card style={{ paddingVertical: 4 }}>
        {letters.map((bed, i) => {
          const t = living.find((x) => x.bed === bed);
          const last = i === letters.length - 1;
          return t ? (
            <Row key={bed} last={last} left={<Avatar name={t.name} path={t.photo?.path} />} title={t.name} sub={property ? rupees(t.rent) : `Bed ${bed} · ${rupees(t.rent)}`} right={<RentPill tenant={t} now={now} />}
              onPress={() => router.push({ pathname: '/tenant/[id]', params: { id: t.id } })} />
          ) : (
            <Row key={bed} last={last} left={<IconTile icon="plus" bg={c.goodBg} color={c.good} />} title={property ? 'Vacant' : `Bed ${bed} is free`} sub={property ? 'Add the tenant' : 'Add a person'}
              onPress={() => router.push({ pathname: '/tenant/form', params: { roomId: id, bed } })} />
          );
        })}
      </Card>

      <Section title="Electricity" />
      <Card>
        <Txt v="small" tone="sub">Meter reading on {formatDate(room.lastReadingDate)}{room.ebMeterNo ? ` · No. ${room.ebMeterNo}` : ''}</Txt>
        <Txt v="h1">{room.lastReading} units</Txt>
        <Button label="Add reading" icon="flash-outline" style={{ marginTop: 14 }} onPress={() => router.push({ pathname: '/reading', params: { roomId: id } })} />
        {readings?.length ? (
          <View style={{ marginTop: 10 }}>
            {readings.map((r, i) => (
              <Row key={r.id} last={i === readings.length - 1} title={`${r.units} units · ${rupees(r.amount)}`}
                sub={`${formatDate(r.date)} · ${r.previous} to ${r.current} at ₹${r.rate}`}
                action={i === 0 ? (
                  <IconButton icon="undo-variant" label="Undo this reading" bg={c.sunk} onPress={() => confirm({
                    title: 'Undo this reading?', message: `The ${rupees(r.amount)} bill is taken off everyone’s balance and the meter goes back to ${r.previous}.`, action: 'Undo reading',
                    onConfirm: () => run(() => deleteReading(r.id), 'Reading undone'),
                  })} />
                ) : undefined} />
            ))}
          </View>
        ) : null}
      </Card>

      {boss && living.length === 0 ? (
        <Button kind="danger" label={property ? 'Delete property' : 'Delete room'} icon="trash-can-outline" style={{ marginTop: 26 }} onPress={() => confirm({
          title: `Delete ${placeName(room)}?`, message: 'Past payments and vacated people are kept.', action: 'Delete',
          onConfirm: async () => { if (await run(() => deleteRoom(id), 'Deleted')) goBack(); },
        })} />
      ) : null}
    </Page>
  );
}

const s = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', gap: 18 } });
