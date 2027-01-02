import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useBoss } from '@/lib/auth';
import { today } from '@/lib/dates';
import { createRoom, updateRoom } from '@/lib/db';
import { buildingIdOf, isProperty } from '@/lib/beds';
import { parseAmount } from '@/lib/money';
import { useRoom, useStore } from '@/lib/store';
import type { RoomKind } from '@/lib/types';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, goBack, Page } from '@/ui/kit';
import { KIND, KIND_OPTIONS } from '@/ui/place';

const str = (n?: number) => (n === undefined ? '' : String(n));

export default function RoomForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const room = useRoom(id);
  const [kind, setKind] = useState<RoomKind>(room?.kind ?? 'room');
  const property = kind !== 'room';
  const { rooms, active, settings } = useStore();
  const [buildingId, setBuildingId] = useState(buildingIdOf(room));
  const boss = useBoss();
  const { busy, run } = useSave();
  const [f, setF] = useState({
    number: room?.number ?? '', floor: str(room?.floor), capacity: str(room?.capacity ?? 3), rent: room?.defaultRent ? str(room.defaultRent) : '',
    meter: room?.ebMeterNo ?? '', reading: str(room?.lastReading), notes: room?.notes ?? '',
  });
  const [openedAt] = useState(f.reading);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (k: keyof typeof f) => (v: string) => {
    setF((o) => ({ ...o, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  // "204" is most likely on floor 2, so offer that until a floor is typed.
  const guess = /^\d{3,4}$/.test(f.number.trim()) ? f.number.trim().slice(0, -2) : '0';

  const save = async () => {
    const number = f.number.trim();
    const floor = Number(f.floor.trim() || guess);
    const rent = f.rent.trim() ? parseAmount(f.rent) : 0;
    const reading = f.reading.trim() ? parseAmount(f.reading) : 0;
    const capacity = property ? 1 : Number(f.capacity);
    const e: Record<string, string> = {};
    if (!number) e.number = property ? 'Enter a name.' : 'Enter the room number.';
    else if (rooms.some((r) => r.id !== id && buildingIdOf(r) === buildingId && r.number.toLowerCase() === number.toLowerCase())) e.number = `${number} already exists in this building.`;
    if (!Number.isInteger(floor) || floor < 0 || floor > 50) e.floor = 'Enter a floor from 0 to 50.';
    if (rent === null) e.rent = 'Enter an amount in rupees.';
    if (reading === null) e.reading = 'Enter the number shown on the meter.';
    const living = id ? active.filter((t) => t.roomId === id).length : 0;
    if (capacity < living) e.capacity = `${living} people live here now.`;
    setErrors(e);
    if (Object.keys(e).length) return;
    const details = { kind, buildingId, number, floor, capacity, defaultRent: rent!, ebMeterNo: f.meter.trim(), notes: f.notes.trim() };
    const meter = { lastReading: reading!, lastReadingDate: today() };
    // Send the meter only if it was edited here, so a reading saved meanwhile is not undone.
    const ok = await run(() => (id ? updateRoom(id, f.reading === openedAt ? details : { ...details, ...meter }) : createRoom({ ...details, ...meter })), id ? 'Changes saved' : `${property ? '' : 'Room '}${number} added`);
    if (ok) goBack();
  };

  return (
    <Page title={id ? `Edit ${room?.number ?? ''}` : 'Add property'} footer={<Button label={id ? 'Save changes' : `Add ${KIND[kind].label.toLowerCase()}`} busy={busy} onPress={save} />}>
      {id && !isProperty(room) ? null : (
        <Label label="Type"><Choice options={id ? KIND_OPTIONS.filter((k) => k.value !== 'room') : KIND_OPTIONS} value={kind} onChange={setKind} /></Label>
      )}
      <Label label="Building" hint={boss ? 'Add or rename buildings in Settings.' : 'An owner or co-owner can add buildings in Settings.'}>
        <Choice options={settings.buildings.map((b) => ({ value: b.id, label: b.name }))} value={buildingId} onChange={setBuildingId} />
      </Label>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1.4 }}>
          <Field label={property ? 'Name' : 'Room number'} value={f.number} onChangeText={put('number')} error={errors.number} placeholder={kind === 'room' ? '101' : kind === 'house' ? 'House 1' : kind === 'shop' ? 'Shop 1' : 'Store room'} autoCapitalize="words" />
        </View>
        <View style={{ flex: 1 }}><Field label="Floor" value={f.floor} onChangeText={put('floor')} error={errors.floor} placeholder={guess} keyboardType="number-pad" hint="0 is ground" /></View>
      </View>
      {property ? null : (
        <Label label="Beds" error={errors.capacity}>
          <Choice options={['1', '2', '3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} value={f.capacity} onChange={put('capacity')} />
        </Label>
      )}
      <Field label={property ? 'Monthly rent' : 'Usual rent per person'} value={f.rent} onChangeText={put('rent')} error={errors.rent} prefix="₹" keyboardType="decimal-pad" placeholder="6000" hint="Filled in for you when you add someone." />
      <Field label="EB meter number" value={f.meter} onChangeText={put('meter')} placeholder="Optional" />
      <Field label={id ? 'Current meter reading' : 'Meter reading today'} value={f.reading} onChangeText={put('reading')} error={errors.reading} keyboardType="decimal-pad" placeholder="0"
        hint={id ? 'Change this only if the meter was replaced or the number is wrong. No bill is made.' : 'The next EB bill is measured from here.'} />
      <Field label="Notes" value={f.notes} onChangeText={put('notes')} multiline placeholder={property ? 'Address, size, agreement dates' : 'AC, attached bathroom, balcony'} />
    </Page>
  );
}
