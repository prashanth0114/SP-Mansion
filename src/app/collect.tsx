import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { placeName, placeOf, receiptName } from '@/lib/beds';
import { charge } from '@/lib/cycle';
import { formatDate, relativeDue, today } from '@/lib/dates';
import { addPayment } from '@/lib/db';
import { applyRent, rentToCollect, upcomingRent } from '@/lib/ledger';
import { parseAmount, rupees } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { ISODate, Payment, PayMethod, Tenant } from '@/lib/types';
import { DateField } from '@/ui/date-field';
import { METHODS } from '@/ui/entries';
import { Choice, Field, Label, useSave, type Option } from '@/ui/form';
import { Button, Card, Empty, goBack, Page, Row, Txt } from '@/ui/kit';
import { offerReceipt } from '@/ui/receipt';
import { Avatar } from '@/ui/tenant-bits';
import { useToast } from '@/ui/toast';

type Kind = 'rent' | 'eb' | 'advance' | 'maintenance' | 'other';
const KINDS: Option<Kind>[] = [
  { value: 'rent', label: 'Rent', icon: 'home-variant-outline' }, { value: 'eb', label: 'Electricity', icon: 'flash-outline' },
  { value: 'advance', label: 'Advance', icon: 'safe' }, { value: 'maintenance', label: 'Maintenance', icon: 'wrench-outline' }, { value: 'other', label: 'Other', icon: 'cash-plus' },
];

const suggested = (t: Tenant, kind: Kind, now: ISODate) =>
  ({ rent: rentToCollect(t, now), eb: Math.max(0, t.ebDue), advance: Math.max(0, t.advance - t.advanceHeld), maintenance: Math.max(0, t.maintenanceDue), other: 0 })[kind];

export default function Collect() {
  const p = useLocalSearchParams<{ tenantId?: string; type?: Kind }>();
  const { active, rooms, now, settings } = useStore();
  const toast = useToast();
  const { busy, run } = useSave();
  const [tenantId, setTenantId] = useState(p.tenantId ?? null);
  const [kind, setKind] = useState<Kind>(p.type ?? 'rent');
  const [typed, setTyped] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<PayMethod>('upi');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const t = active.find((x) => x.id === tenantId);
  const placeAt = (id: string) => rooms.find((r) => r.id === id);

  if (!t) {
    const first = upcomingRent(active, now);
    const list = [...first, ...active.filter((x) => !first.includes(x)).sort((a, b) => a.name.localeCompare(b.name))];
    return (
      <Page title="Who is paying?">
        {list.length === 0 ? <Empty icon="account-plus-outline" title="Nobody to collect from" text="Add a person first." /> : (
          <Card style={{ paddingVertical: 4 }}>
            {list.map((x, i) => (
              <Row key={x.id} last={i === list.length - 1} left={<Avatar name={x.name} path={x.photo?.path} />} title={x.name}
                sub={`${placeName(placeAt(x.roomId))} · ${relativeDue(x.nextDue, now)}`} right={<Txt v="strong">{rupees(rentToCollect(x, now))}</Txt>} onPress={() => setTenantId(x.id)} />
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
    if (kind === 'maintenance' && amount > t.maintenanceDue) return setError(`They owe ${rupees(Math.max(0, t.maintenanceDue))} for maintenance.`);
    if (kind === 'rent' && t.rent <= 0) return setError('Set a monthly rent for this person first.');
    setError('');
    let saved: Payment | undefined;
    await run(async () => {
      saved = await addPayment({ tenantId: t.id, roomNumber: placeAt(t.roomId)?.number ?? '–', type: kind, amount, date, method, note: note.trim(), issuer: receiptName(settings, placeAt(t.roomId)) });
    });
    if (!saved) return;
    goBack();
    offerReceipt(settings.propertyName, [saved], toast);
  };

  return (
    <Page title="Collect payment" footer={<Button icon="check" label={amount ? `Record ${rupees(amount)}` : 'Record payment'} busy={busy} onPress={save} />}>
      <Card style={{ paddingVertical: 4, marginBottom: 20 }}>
        <Row last left={<Avatar name={t.name} path={t.photo?.path} />} title={t.name} sub={placeOf(placeAt(t.roomId), t)} right={<Txt v="small" tone="sub">Change</Txt>} onPress={() => { setTenantId(null); setTyped(null); }} />
      </Card>
      <Label label="Payment for"><Choice options={KINDS.filter((k) => k.value !== 'maintenance' || t.maintenanceDue > 0)} value={kind} onChange={(k) => { setKind(k); setTyped(null); setError(''); }} /></Label>
      <Field label="Amount" prefix="₹" value={text} onChangeText={(v) => { setTyped(v); setError(''); }} error={error} keyboardType="decimal-pad" placeholder="0" />
      {after ? (
        <Animated.View entering={FadeIn} style={{ marginTop: -6, marginBottom: 18 }}>
          <Txt v="small" tone={after.monthsCovered ? 'good' : 'warn'}>
            {after.monthsCovered
              ? `Pays for ${after.rentFor}. Next rent due ${formatDate(after.nextDue)}${after.rentCredit ? `, with ${rupees(after.rentCredit)} already paid` : ''}.`
              : `Part payment. ${rupees(charge(t, t.nextDue) - after.rentCredit)} still due for ${formatDate(t.nextDue)}.`}
          </Txt>
        </Animated.View>
      ) : <View />}
      <Label label="Paid by"><Choice options={METHODS} value={method} onChange={setMethod} /></Label>
      <DateField label="Received on" value={date} onChange={setDate} max={today()} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Optional" />
    </Page>
  );
}
