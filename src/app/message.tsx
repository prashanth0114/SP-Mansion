import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { placeOf } from '@/lib/beds';
import { audiences, canMessage, fillMessage, inAudience } from '@/lib/bulk';
import { whatsApp } from '@/lib/contact';
import { useStore } from '@/lib/store';
import { floorName } from '@/ui/facade';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, Card, Empty, Icon, Page, Row, Section, Txt } from '@/ui/kit';
import { useColors } from '@/ui/theme';

/**
 * WhatsApp has no free way for an app to send to many people by itself. So each chat is opened
 * with the message typed in, and the person presses send there and comes back for the next one.
 */
export default function BulkMessage() {
  const c = useColors();
  const p = useLocalSearchParams<{ to?: string }>();
  const { active, rooms, settings, now } = useStore();
  const { busy, run } = useSave();
  const [audience, setAudience] = useState(p.to ?? 'all');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [opened, setOpened] = useState<string[]>([]);
  const [typed, setTyped] = useState<string | null>(null);
  const roomOf = (id: string) => rooms.find((r) => r.id === id);

  const text = typed ?? (audience === 'owes' ? `Hi {name}, your rent of {amount} for {room}, ${settings.propertyName} is due. Please pay soon. Thank you.` : '');
  const people = active.filter((t) => inAudience(audience, t, roomOf(t.roomId), now))
    .sort((a, b) => rooms.findIndex((r) => r.id === a.roomId) - rooms.findIndex((r) => r.id === b.roomId) || a.bed.localeCompare(b.bed));
  const chosen = people.filter((t) => canMessage(t) && !skipped.includes(t.id));
  const waiting = chosen.filter((t) => !opened.includes(t.id));
  const next = waiting[0];
  const preview = next ?? chosen[0];

  const open = (t: typeof next) => run(async () => {
    await whatsApp(t.phone, fillMessage(text.trim(), t, roomOf(t.roomId), now));
    setOpened((o) => [...o, t.id]);
  });
  const restart = (change: () => void) => {
    change();
    setOpened([]);
  };

  return (
    <Page title="Message on WhatsApp" footer={next
      ? <Button icon="whatsapp" label={`Open chat ${chosen.length - waiting.length + 1} of ${chosen.length}: ${next.name}`} busy={busy} disabled={!text.trim()} onPress={() => open(next)} />
      : chosen.length ? <Button kind="quiet" icon="restart" label="Start again" onPress={() => setOpened([])} /> : undefined}>
      <Label label="Send to"><Choice options={audiences(settings.buildings, rooms, floorName)} value={audience} onChange={(v) => restart(() => { setAudience(v); setSkipped([]); })} /></Label>
      <Field label="Message" value={text} onChangeText={(v) => restart(() => setTyped(v))} multiline placeholder="Hi {name}, there will be no water tomorrow from 10 to 12."
        hint="{name}, {room} and {amount} are filled in for each person. {amount} is the rent they owe." />
      {preview && text.trim() ? (
        <Card style={{ marginBottom: 18 }}>
          <Txt v="small" tone="sub">What {preview.name} gets</Txt>
          <Txt>{fillMessage(text.trim(), preview, roomOf(preview.roomId), now)}</Txt>
        </Card>
      ) : null}
      <Txt v="small" tone="sub">Each chat opens with the message typed in. Press send in WhatsApp, then come back here for the next person.</Txt>
      <Section title={`People (${chosen.length})`} />
      {people.length === 0 ? <Empty icon="check" title="Nobody here" text={audience === 'owes' ? 'Nobody owes rent right now.' : 'Choose another group.'} /> : (
        <Card style={{ paddingVertical: 4 }}>
          {people.map((t, i) => {
            const ok = canMessage(t);
            const on = ok && !skipped.includes(t.id);
            const done = opened.includes(t.id);
            return (
              <Row key={t.id} last={i === people.length - 1} title={t.name}
                left={<Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} color={on ? c.good : c.sub} />}
                sub={ok ? placeOf(roomOf(t.roomId), t) : 'No mobile number saved'}
                right={done ? <View style={{ flexDirection: 'row', gap: 4 }}><Icon name="check" size={17} color={c.good} /><Txt v="small" tone="good">Opened</Txt></View> : undefined}
                onPress={ok ? () => setSkipped((x) => (x.includes(t.id) ? x.filter((id) => id !== t.id) : [...x, t.id])) : undefined} />
            );
          })}
        </Card>
      )}
    </Page>
  );
}
