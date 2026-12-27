import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { formatDate, relativeDue, today } from '@/lib/dates';
import { addPayment } from '@/lib/db';
import { applyRent, rentToCollect, upcomingRent } from '@/lib/ledger';
import { parseAmount, rupees } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { ISODate, PayMethod, Tenant } from '@/lib/types';
import { DateField } from '@/ui/date-field';
import { METHODS } from '@/ui/entries';
import { Choice, Field, Label, useSave, type Option } from '@/ui/form';
import { Button, Card, Empty, goBack, Page, Row, Txt } from '@/ui/kit';
import { Avatar } from '@/ui/tenant-bits';

type Kind = 'rent' | 'eb' | 'advance' | 'other';
const KINDS: Option<Kind>[] = [
  { value: 'rent', label: 'Rent', icon: 'home-variant-outline' }, { value: 'eb', label: 'Electricity', icon: 'flash-outline' },
  { value: 'advance', label: 'Advance', icon: 'safe' }, { value: 'other', label: 'Other', icon: 'cash-plus' },
];

const suggested = (t: Tenant, kind: Kind, now: ISODate) =>
  ({ rent: rentToCollect(t, now), eb: Math.max(0, t.ebDue), advance: Math.max(0, t.advance - t.advanceHeld), other: 0 })[kind];

export default function Collect() {
  const p = useLocalSearchParams<{ tenantId?: string; type?: Kind }>();
  const { active, rooms, now } = useStore();
  const { busy, run } = useSave();
  const [tenantId, setTenantId] = useState(p.tenantId ?? null);
  const [kind, setKind] = useState<Kind>(p.type ?? 'rent');
  const [typed, setTyped] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<PayMethod>('upi');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const t = active.find((x) => x.id === tenantId);
  const roomNo = (id: string) => rooms.find((r) => r.id === id)?.number ?? '–';

  if (!t) {
    const first = upcomingRent(active, now);
    const list = [...first, ...active.filter((x) => !first.includes(x)).sort((a, b) => a.name.localeCompare(b.name))];
    return (
      <Page title="Who is paying?">
        {list.length === 0 ? <Empty icon="account-plus-outline" title="Nobody to collect from" text="Add a person first." /> : (
          <Card style={{ paddingVertical: 4 }}>
            {list.map((x, i) => (
              <Row key={x.id} last={i === list.length - 1} left={<Avatar name={x.name} path={x.photo?.path} />} title={x.name}
                sub={`Room ${roomNo(x.roomId)} · ${relativeDue(x.nextDue, now)}`} right={<Txt v="strong">{rupees(rentToCollect(x, now))}</Txt>} onPress={() => setTenantId(x.id)} />
            ))}
          </Card>
        )}
      </Page>
    );
  }

  const hint = suggested(t, kind, now);
  const text = typed ?? (hint ? String(hint) : '');
  const amount = parseAmount(text);
  const after = kind === 'rent' && amount ? applyRent(t, amount) : null;

  const save = async () => {
    if (!amount) return setError('Enter the amount received.');
    if (kind === 'eb' && amount > t.ebDue) return setError(`They owe ${rupees(Math.max(0, t.ebDue))} for electricity.`);
    if (kind === 'rent' && t.rent <= 0) return setError('Set a monthly rent for this person first.');
    setError('');
    const ok = await run(() => addPayment({ tenantId: t.id, roomNumber: roomNo(t.roomId), type: kind, amount, date, method, note: note.trim() }), `${rupees(amount)} received from ${t.name}`);
    if (ok) goBack();
  };

  return (
    <Page title="Collect payment" footer={<Button icon="check" label={amount ? `Record ${rupees(amount)}` : 'Record payment'} busy={busy} onPress={save} />}>
      <Card style={{ paddingVertical: 4, marginBottom: 20 }}>
        <Row last left={<Avatar name={t.name} path={t.photo?.path} />} title={t.name} sub={`Room ${roomNo(t.roomId)} · Bed ${t.bed}`} right={<Txt v="small" tone="sub">Change</Txt>} onPress={() => { setTenantId(null); setTyped(null); }} />
      </Card>
      <Label label="Payment for"><Choice options={KINDS} value={kind} onChange={(k) => { setKind(k); setTyped(null); setError(''); }} /></Label>
      <Field label="Amount" prefix="₹" value={text} onChangeText={(v) => { setTyped(v); setError(''); }} error={error} keyboardType="decimal-pad" placeholder="0" />
      {after ? (
        <Animated.View entering={FadeIn} style={{ marginTop: -6, marginBottom: 18 }}>
          <Txt v="small" tone={after.monthsCovered ? 'good' : 'warn'}>
            {after.monthsCovered
              ? `Covers ${after.monthsCovered} month${after.monthsCovered > 1 ? 's' : ''}. Next rent due ${formatDate(after.nextDue)}${after.rentCredit ? `, with ${rupees(after.rentCredit)} already paid` : ''}.`
              : `Part payment. ${rupees(t.rent - after.rentCredit)} still due for ${formatDate(t.nextDue)}.`}
          </Txt>
        </Animated.View>
      ) : <View />}
      <Label label="Paid by"><Choice options={METHODS} value={method} onChange={setMethod} /></Label>
      <DateField label="Received on" value={date} onChange={setDate} max={today()} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Optional" />
    </Page>
  );
}
