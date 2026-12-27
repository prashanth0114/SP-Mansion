import { onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { signOut, useMember } from '@/lib/auth';
import { addMember, col, removeMember, saveSettings } from '@/lib/db';
import { parseAmount } from '@/lib/money';
import { sendTest } from '@/lib/notifications';
import { useStore } from '@/lib/store';
import type { Member } from '@/lib/types';
import { confirm } from '@/ui/confirm';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, Card, IconButton, IconTile, Page, Row, Section, Txt } from '@/ui/kit';

const ROLES = [{ value: 'manager' as const, label: 'Manager' }, { value: 'owner' as const, label: 'Owner' }];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

export default function SettingsScreen() {
  const me = useMember();
  const owner = me.role === 'owner';
  const { settings } = useStore();
  const { busy, run } = useSave();
  const [name, setName] = useState(settings.propertyName);
  const [rate, setRate] = useState(String(settings.ebRate));
  const [before, setBefore] = useState(String(settings.remindDaysBefore));
  const [hour, setHour] = useState(String(settings.remindHour));
  const [error, setError] = useState('');

  const save = () => {
    const ebRate = parseAmount(rate);
    if (!ebRate) return setError('Enter the price of one unit.');
    setError('');
    run(() => saveSettings({ propertyName: name.trim() || 'SP Mansion', ebRate, remindDaysBefore: Number(before), remindHour: Number(hour) }), 'Settings saved');
  };

  return (
    <Page title="Settings">
      {owner ? (
        <>
          <Field label="Property name" value={name} onChangeText={setName} maxLength={30} />
          <Field label="EB price per unit" prefix="₹" value={rate} onChangeText={setRate} error={error} keyboardType="decimal-pad" hint="Used for every new reading. You can change it per bill." />
          <Label label="Remind before rent is due">
            <Choice options={['0', '1', '2', '3', '5', '7'].map((v) => ({ value: v, label: v === '0' ? 'Off' : `${v} day${v === '1' ? '' : 's'}` }))} value={before} onChange={setBefore} />
          </Label>
          <Label label="Reminder time"><Choice scroll options={[7, 8, 9, 10, 12, 18, 20].map((h) => ({ value: String(h), label: hourLabel(h) }))} value={hour} onChange={setHour} /></Label>
          <Button label="Save settings" busy={busy} onPress={save} />
        </>
      ) : <Txt tone="sub">Only an owner can change the property name, EB price and staff.</Txt>}
      <Button kind="quiet" icon="bell-ring-outline" label="Send a test reminder" style={{ marginTop: 10 }} onPress={() => run(sendTest, 'Look for it in a moment')} />
      {owner ? <Staff me={me} /> : null}
      <Section title="Account" />
      <Card style={{ paddingVertical: 4 }}><Row last left={<IconTile icon="account-outline" />} title={me.email} sub={owner ? 'Owner' : 'Manager'} /></Card>
      <Button kind="danger" icon="logout" label="Sign out" style={{ marginTop: 12 }} onPress={() => run(signOut)} />
    </Page>
  );
}

function Staff({ me }: { me: Member }) {
  const { busy, run } = useSave();
  const [list, setList] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Member['role']>('manager');
  const [error, setError] = useState('');
  useEffect(() => onSnapshot(col.members, (s) => setList(s.docs.map((d) => ({ email: d.id, role: d.data().role }))), () => setList([])), []);

  const add = async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(e)) return setError('Enter a full Gmail address.');
    if (list.some((m) => m.email === e)) return setError('They already have access.');
    setError('');
    if (await run(() => addMember(e, role), `${e} can sign in now`)) setEmail('');
  };

  return (
    <>
      <Section title="Staff" />
      <Card style={{ paddingVertical: 4, marginBottom: 16 }}>
        {list.map((m, i) => (
          <Row key={m.email} last={i === list.length - 1} title={m.email} sub={m.role === 'owner' ? 'Owner' : 'Manager'}
            action={m.email === me.email ? <Txt v="small" tone="sub">You</Txt> : (
              <IconButton icon="account-remove-outline" label={`Remove ${m.email}`} onPress={() => confirm({
                title: 'Remove access?', message: `${m.email} is signed out of your data right away.`, action: 'Remove', onConfirm: () => run(() => removeMember(m.email), 'Access removed'),
              })} />
            )} />
        ))}
      </Card>
      <Field label="Give someone access" value={email} onChangeText={setEmail} error={error} placeholder="name@gmail.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Label label="Role" hint="Owners can also change settings and staff, and delete rooms and people."><Choice options={ROLES} value={role} onChange={setRole} /></Label>
      <Button kind="quiet" icon="account-plus-outline" label="Add to staff" busy={busy} onPress={add} />
    </>
  );
}
