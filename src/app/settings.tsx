import { onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { signOut, useMember } from '@/lib/auth';
import { buildingIdOf } from '@/lib/beds';
import { col, newId, saveSettings, setRole } from '@/lib/db';
import { parseAmount } from '@/lib/money';
import { sendTest } from '@/lib/notifications';
import { isBoss, isOffice, ROLE_LABEL, rolesToGive } from '@/lib/roles';
import { useStore } from '@/lib/store';
import type { Member, Role } from '@/lib/types';
import { confirm } from '@/ui/confirm';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, Card, IconButton, IconTile, Page, Row, Section, Txt } from '@/ui/kit';

const options = (roles: Role[]) => roles.map((value) => ({ value, label: ROLE_LABEL[value] }));
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

export default function SettingsScreen() {
  const me = useMember();
  const boss = isBoss(me.role);
  const { settings, rooms } = useStore();
  const { busy, run } = useSave();
  const [name, setName] = useState(settings.propertyName);
  const [buildings, setBuildings] = useState(settings.buildings);
  const [rate, setRate] = useState(String(settings.ebRate));
  const [before, setBefore] = useState(String(settings.remindDaysBefore));
  const [hour, setHour] = useState(String(settings.remindHour));
  const [error, setError] = useState('');

  const inUse = (id: string) => rooms.some((r) => buildingIdOf(r) === id);
  const save = () => {
    const ebRate = parseAmount(rate);
    if (!ebRate) return setError('Enter the price of one unit.');
    setError('');
    // A building left without a name is dropped, unless something is in it.
    const named = buildings.map((b) => ({ ...b, name: b.name.trim() })).filter((b) => b.name || b.id === 'main' || inUse(b.id))
      .map((b) => ({ ...b, name: b.name || settings.buildings.find((x) => x.id === b.id)?.name || 'Building' }));
    setBuildings(named);
    run(() => saveSettings({ propertyName: name.trim() || settings.propertyName, buildings: named, ebRate, remindDaysBefore: Number(before), remindHour: Number(hour) }), 'Settings saved');
  };

  return (
    <Page title="Settings">
      {boss ? (
        <>
          <Field label="Mansion name" value={name} onChangeText={setName} maxLength={40} hint="Printed on receipts. Receipts already made keep the old name." />
          <Label label="Buildings" hint="The first one is the mansion’s building. Add others that have shops or houses for rent.">
            {buildings.map((b, i) => (
              <View key={b.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <View style={{ flex: 1, marginBottom: -10 }}>
                  <Field label={i === 0 ? 'Mansion building or complex name' : `Building ${i + 1}`} value={b.name} maxLength={40}
                    onChangeText={(v) => setBuildings((l) => l.map((x) => (x.id === b.id ? { ...x, name: v } : x)))} placeholder="Building name" />
                </View>
                {b.id !== 'main' && !inUse(b.id) ? (
                  <View style={{ marginTop: 33 }}><IconButton icon="close" label={`Remove ${b.name || 'building'}`} onPress={() => setBuildings((l) => l.filter((x) => x.id !== b.id))} /></View>
                ) : null}
              </View>
            ))}
            <Button kind="quiet" icon="plus" label="Add building" style={{ marginTop: 6 }} onPress={() => setBuildings((l) => [...l, { id: newId(), name: '' }])} />
          </Label>
          <Field label="EB price per unit" prefix="₹" value={rate} onChangeText={setRate} error={error} keyboardType="decimal-pad" hint="Used for every new reading. You can change it per bill." />
          <Label label="Remind before rent is due">
            <Choice options={['0', '1', '2', '3', '5', '7'].map((v) => ({ value: v, label: v === '0' ? 'Off' : `${v} day${v === '1' ? '' : 's'}` }))} value={before} onChange={setBefore} />
          </Label>
          <Label label="Reminder time"><Choice scroll options={[7, 8, 9, 10, 12, 18, 20].map((h) => ({ value: String(h), label: hourLabel(h) }))} value={hour} onChange={setHour} /></Label>
          <Button label="Save settings" busy={busy} onPress={save} />
        </>
      ) : <Txt tone="sub">Only an owner or co-owner can change the mansion’s details and who has access.</Txt>}
      {isOffice(me.role) ? <Button kind="quiet" icon="bell-ring-outline" label="Send a test reminder" style={{ marginTop: 10 }} onPress={() => run(sendTest, 'Look for it in a moment')} /> : null}
      {boss ? <Staff me={me} /> : null}
      <Section title="Account" />
      <Card style={{ paddingVertical: 4 }}><Row last left={<IconTile icon="account-outline" />} title={me.email} sub={ROLE_LABEL[me.role]} /></Card>
      <Button kind="danger" icon="logout" label="Sign out" style={{ marginTop: 12 }} onPress={() => run(signOut)} />
    </Page>
  );
}

const RANK: Role[] = ['owner', 'coowner', 'manager', 'staff', 'blocked'];

function Staff({ me }: { me: Member }) {
  const { busy, run } = useSave();
  const [list, setList] = useState<Member[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [role, setNewRole] = useState<Role>('manager');
  const [error, setError] = useState('');
  useEffect(() => onSnapshot(col.members, (s) => setList(s.docs.map((d) => ({ email: d.id, role: d.data().role, name: d.data().name }))), () => setList([])), []);
  const people = [...list].sort((a, b) => RANK.indexOf(a.role) - RANK.indexOf(b.role) || a.email.localeCompare(b.email));

  const change = (m: Member, next: Role) => {
    if (next === m.role) return;
    const give = () => run(() => setRole(m.email, next), next === 'blocked' ? 'Access removed' : `${m.name || m.email} is now ${ROLE_LABEL[next].toLowerCase()}`);
    if (next !== 'blocked') return give();
    confirm({ title: 'Remove access?', message: `${m.email} can no longer open your data, and cannot join again unless you give them a role here.`, action: 'Remove', onConfirm: give });
  };
  const add = async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(e)) return setError('Enter a full Gmail address.');
    if (list.some((m) => m.email === e)) return setError('They are already in the list above. Tap their name to change the role.');
    setError('');
    if (await run(() => setRole(e, role), `${e} can sign in now`)) setEmail('');
  };

  return (
    <>
      <Section title="People with access" />
      <Txt v="small" tone="sub" style={{ marginBottom: 12 }}>Anyone who signs in joins as staff. Staff see rooms, names and phone numbers, but no amounts or ID proofs. Tap someone to change their role or remove them.</Txt>
      <Card style={{ paddingVertical: 4, marginBottom: 16 }}>
        {people.map((m, i) => {
          const mine = m.email === me.email;
          const give = mine ? [] : rolesToGive(me.role, m.role);
          const last = i === people.length - 1;
          return (
            <View key={m.email}>
              <Row last={last || open === m.email} title={m.name || m.email} sub={m.name ? m.email : undefined} onPress={give.length ? () => setOpen(open === m.email ? null : m.email) : undefined}
                right={<Txt v="small" tone={m.role === 'blocked' ? 'bad' : 'sub'}>{mine ? `You · ${ROLE_LABEL[m.role]}` : ROLE_LABEL[m.role]}</Txt>} />
              {open === m.email && give.length ? <View style={{ paddingBottom: 14 }}><Choice options={options(give)} value={m.role} onChange={(r) => change(m, r)} /></View> : null}
            </View>
          );
        })}
      </Card>
      <Field label="Add someone before they sign in" value={email} onChangeText={setEmail} error={error} placeholder="name@gmail.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Label label="Role" hint="Managers run rent, payments and people. Co-owners can also change settings, delete, and change roles, but cannot touch an owner.">
        <Choice options={options(rolesToGive(me.role, 'staff').filter((r) => r !== 'blocked'))} value={role} onChange={setNewRole} />
      </Label>
      <Button kind="quiet" icon="account-plus-outline" label="Add" busy={busy} onPress={add} />
    </>
  );
}
