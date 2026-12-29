import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isProperty } from '@/lib/beds';
import { formatDate, today } from '@/lib/dates';
import { addReading } from '@/lib/db';
import { splitBill } from '@/lib/ledger';
import { parseAmount, rupees } from '@/lib/money';
import { useStore } from '@/lib/store';
import { DateField } from '@/ui/date-field';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, Card, CountUp, Empty, goBack, Page, Rise, Row, Txt } from '@/ui/kit';
import { Avatar } from '@/ui/tenant-bits';

export default function ReadingForm() {
  const p = useLocalSearchParams<{ roomId?: string }>();
  const { rooms, active, settings } = useStore();
  const { busy, run } = useSave();
  const [roomId, setRoomId] = useState(p.roomId ?? null);
  const [value, setValue] = useState('');
  const [rate, setRate] = useState(String(settings.ebRate));
  const [date, setDate] = useState(today());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const room = rooms.find((r) => r.id === roomId);
  const living = active.filter((t) => t.roomId === roomId);

  if (!rooms.length) return <Page title="EB reading"><Empty icon="door" title="Add a room first" text="Readings belong to a room’s meter." /></Page>;

  const current = parseAmount(value);
  const perUnit = parseAmount(rate);
  const units = room && current !== null && current >= room.lastReading ? Math.round((current - room.lastReading) * 100) / 100 : null;
  const amount = units !== null && perUnit !== null ? Math.round(units * perUnit) : null;
  const shares = splitBill(amount ?? 0, living.map((t) => t.id));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!room) e.room = 'Choose a room or property.';
    if (current === null) e.value = 'Enter the number shown on the meter.';
    else if (room && current < room.lastReading) e.value = `The last reading was ${room.lastReading}. Enter that or higher.`;
    if (!perUnit) e.rate = 'Enter the price of one unit.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const ok = await run(() => addReading({ roomId: room!.id, date, current: current!, rate: perUnit!, tenantIds: living.map((t) => t.id) }), 'Reading saved');
    if (ok) goBack();
  };

  return (
    <Page title="EB reading" footer={<Button icon="flash" label="Save and split bill" busy={busy} onPress={save} />}>
      <Label label="Room or property" error={errors.room}><Choice scroll options={rooms.map((r) => ({ value: r.id, label: r.number }))} value={roomId} onChange={(v) => { setRoomId(v); setErrors({}); }} /></Label>
      <Field label="Meter reading now" value={value} onChangeText={(v) => { setValue(v); setErrors({}); }} error={errors.value} keyboardType="decimal-pad" placeholder={room ? String(room.lastReading) : '0'}
        hint={room ? `Last reading ${room.lastReading} on ${formatDate(room.lastReadingDate)}` : undefined} />
      <Field label="Price per unit" prefix="₹" value={rate} onChangeText={(v) => { setRate(v); setErrors({}); }} error={errors.rate} keyboardType="decimal-pad" />
      <DateField label="Read on" value={date} onChange={setDate} max={today()} />
      {room && amount !== null ? (
        <Rise>
          <Card>
            <Txt v="small" tone="sub">Bill for {units} units</Txt>
            <CountUp v="h1" value={amount} format={rupees} />
            <View style={{ marginTop: 6 }}>
              {living.length === 0 ? <Txt tone="sub">Nobody lives here, so no one is charged.</Txt> : living.map((t, i) => (
                <Row key={t.id} last={i === living.length - 1} left={<Avatar name={t.name} path={t.photo?.path} size={40} />} title={t.name} sub={isProperty(room) ? undefined : `Bed ${t.bed}`} right={<Txt v="strong">{rupees(shares[t.id])}</Txt>} />
              ))}
            </View>
          </Card>
        </Rise>
      ) : null}
    </Page>
  );
}
