import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { today } from '@/lib/dates';
import { vacateTenant } from '@/lib/db';
import { rentOwed } from '@/lib/ledger';
import { parseAmount, rupees } from '@/lib/money';
import { useRoom, useStore, useTenant } from '@/lib/store';
import type { PayMethod } from '@/lib/types';
import { DateField } from '@/ui/date-field';
import { METHODS } from '@/ui/entries';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, Card, Empty, goBack, Page, Row, Txt } from '@/ui/kit';

export default function Vacate() {
  const { tenantId } = useLocalSearchParams<{ tenantId: string }>();
  const t = useTenant(tenantId);
  const room = useRoom(t?.roomId);
  const { now } = useStore();
  const { busy, run } = useSave();
  const [date, setDate] = useState(today());
  const [typed, setTyped] = useState<string | null>(null);
  const [method, setMethod] = useState<PayMethod>('upi');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  if (!t) return <Page title="Vacate"><Empty icon="account-outline" title="Person not found" text="They may have been deleted." /></Page>;

  const rent = rentOwed(t, now);
  const eb = Math.max(0, t.ebDue);
  const maintenance = Math.max(0, t.maintenanceDue);
  const text = typed ?? String(Math.max(0, t.advanceHeld - rent - eb - maintenance));
  const refund = parseAmount(text || '0');
  const kept = refund === null ? 0 : t.advanceHeld - refund;

  const save = async () => {
    if (refund === null) return setError('Enter an amount in rupees.');
    if (refund > t.advanceHeld) return setError(`You hold ${rupees(t.advanceHeld)}.`);
    setError('');
    const ok = await run(() => vacateTenant(t.id, { date, refund, method, note: note.trim(), roomNumber: room?.number ?? '–' }), `${t.name} has vacated`);
    if (ok) goBack();
  };

  return (
    <Page title={`Vacate ${t.name}`} footer={<Button label="Confirm and vacate" icon="door-open" busy={busy} onPress={save} />}>
      <Card style={{ paddingVertical: 4, marginBottom: 20 }}>
        <Row title="Advance held" right={<Txt v="strong">{rupees(t.advanceHeld)}</Txt>} />
        <Row title="Rent owed" right={<Txt v="strong" tone={rent ? 'bad' : 'ink'}>{rupees(rent)}</Txt>} />
        {maintenance ? <Row title="Maintenance owed" right={<Txt v="strong" tone="bad">{rupees(maintenance)}</Txt>} /> : null}
        <Row title="Electricity owed" sub="Take a final EB reading first" right={<Txt v="strong" tone={eb ? 'bad' : 'ink'}>{rupees(eb)}</Txt>} last />
      </Card>
      <DateField label="Vacating date" value={date} onChange={setDate} />
      <Field label="Refund to tenant" prefix="₹" value={text} onChangeText={(v) => { setTyped(v); setError(''); }} error={error} keyboardType="decimal-pad"
        hint={kept > 0 ? `${rupees(kept)} is kept and counted as income.` : 'The full advance goes back.'} />
      {refund ? <Label label="Refund by"><Choice options={METHODS} value={method} onChange={setMethod} /></Label> : null}
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Painting charge, unpaid rent" />
      <Txt v="small" tone="sub">Their record and documents stay under People, Vacated.</Txt>
    </Page>
  );
}
