import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { bedLetters, buildingOf, isProperty, placeName, placeOf } from '@/lib/beds';
import { call, whatsApp } from '@/lib/contact';
import { useStore } from '@/lib/store';
import type { Room, Tenant } from '@/lib/types';

import { floorName } from './facade';
import { useSave } from './form';
import { Button, Card, Icon, IconTile, Page, Rise, Row, Section, Txt } from './kit';
import { KIND } from './place';
import { Avatar } from './tenant-bits';
import { useColors } from './theme';

/** Staff see who lives where and how to reach them. Nothing here may show money or ID proofs. */
export function StaffPerson({ t, room }: { t: Tenant; room: Room | undefined }) {
  const { run } = useSave();
  return (
    <Page title="">
      <Rise style={s.hero}>
        <Avatar name={t.name} path={t.photo?.path} size={104} />
        <Txt v="h1" style={{ textAlign: 'center', marginTop: 10 }}>{t.name}</Txt>
        <Txt tone="sub">{placeOf(room, t)}</Txt>
        {t.organisation ? <Txt tone="sub">{t.organisation}</Txt> : null}
      </Rise>
      <Section title="Contact" />
      <Card style={{ gap: 10 }}>
        <Txt v="h2" selectable>{t.phone}</Txt>
        <View style={s.buttons}>
          <Button kind="quiet" icon="phone" label="Call" style={{ flex: 1 }} onPress={() => run(() => call(t.phone))} />
          <Button kind="quiet" icon="whatsapp" label="WhatsApp" style={{ flex: 1 }} onPress={() => run(() => whatsApp(t.phone))} />
        </View>
      </Card>
      {t.emergencyPhone ? (
        <>
          <Section title="Emergency contact" />
          <Card style={{ gap: 10 }}>
            {t.emergencyName ? <Txt v="strong">{t.emergencyName}</Txt> : null}
            <Txt v="h2" selectable>{t.emergencyPhone}</Txt>
            <Button kind="quiet" icon="phone-alert-outline" label="Call emergency contact" onPress={() => run(() => call(t.emergencyPhone))} />
          </Card>
        </>
      ) : null}
    </Page>
  );
}

export function StaffRoom({ room }: { room: Room }) {
  const c = useColors();
  const { active, settings } = useStore();
  const property = isProperty(room);
  const living = active.filter((t) => t.roomId === room.id);
  const letters = [...new Set([...bedLetters(room.capacity), ...living.map((t) => t.bed)])].sort();
  return (
    <Page title={placeName(room)}>
      <Txt tone="sub">{[KIND[room.kind ?? 'room'].label, buildingOf(settings.buildings, room).name, floorName(room.floor)].join(' · ')}</Txt>
      <Section title={property ? 'Tenant' : 'Beds'} />
      <Card style={{ paddingVertical: 4 }}>
        {letters.map((bed, i) => {
          const t = living.find((x) => x.bed === bed);
          const last = i === letters.length - 1;
          return t ? (
            <Row key={bed} last={last} left={<Avatar name={t.name} path={t.photo?.path} />} title={t.name} sub={property ? t.phone : `Bed ${bed} · ${t.phone}`}
              right={<Icon name="chevron-right" color={c.sub} />} onPress={() => router.push({ pathname: '/tenant/[id]', params: { id: t.id } })} />
          ) : <Row key={bed} last={last} left={<IconTile icon="bed-empty" />} title={property ? 'Vacant' : `Bed ${bed} is free`} />;
        })}
      </Card>
    </Page>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: 'center', marginBottom: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
});
