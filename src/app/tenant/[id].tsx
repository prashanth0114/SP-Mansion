import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Modal, StyleSheet, View } from 'react-native';

import { useBoss, useOffice } from '@/lib/auth';
import { isProperty, placeOf } from '@/lib/beds';
import { call, rentMessage, whatsApp } from '@/lib/contact';
import { describeMonth, partDays } from '@/lib/cycle';
import { formatDate } from '@/lib/dates';
import { deleteTenant } from '@/lib/db';
import { fileUrl, removeFiles } from '@/lib/files';
import { rentOwed, rentToCollect } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { useRoom, useStore, useTenant, useTenantPayments } from '@/lib/store';
import type { StoredFile, Tenant } from '@/lib/types';
import { confirm } from '@/ui/confirm';
import { PaymentRow } from '@/ui/entries';
import { useSave } from '@/ui/form';
import { Button, Card, CountUp, Empty, goBack, Icon, IconButton, IconTile, Page, Press, Rise, Row, Section, Txt, type IconName } from '@/ui/kit';
import { StaffPerson } from '@/ui/staff-view';
import { Avatar, RentPill } from '@/ui/tenant-bits';
import { useColors } from '@/ui/theme';

import { docLabel } from './form';

export default function TenantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTenant(id);
  const room = useRoom(t?.roomId);
  const office = useOffice();
  if (!t) return <Page title="Person"><Empty icon="account-outline" title="Person not found" text="They may have been deleted." /></Page>;
  return office ? <FullPerson t={t} /> : <StaffPerson t={t} room={room} />;
}

function FullPerson({ t }: { t: Tenant }) {
  const c = useColors();
  const { id } = t;
  const room = useRoom(t.roomId);
  const { now, settings } = useStore();
  const boss = useBoss();
  const payments = useTenantPayments(id);
  const { run } = useSave();
  const [viewing, setViewing] = useState<string | null>(null);

  const living = t.status === 'active';
  const owed = rentOwed(t, now);
  const openFile = (file: StoredFile) => run(async () => {
    const url = await fileUrl(file.path);
    if (file.contentType === 'application/pdf') await Linking.openURL(url);
    else setViewing(url);
  });
  const collect = (type: 'rent' | 'eb' | 'advance' | 'maintenance') => router.push({ pathname: '/collect', params: { tenantId: id, type } });

  return (
    <Page title="" right={<IconButton icon="pencil-outline" label="Edit details" onPress={() => router.push({ pathname: '/tenant/form', params: { id } })} />}>
      <Rise style={s.hero}>
        <Press disabled={!t.photo} onPress={() => t.photo && openFile(t.photo)} accessibilityLabel={`Photo of ${t.name}`}><Avatar name={t.name} path={t.photo?.path} size={104} /></Press>
        <Txt v="h1" style={{ textAlign: 'center', marginTop: 10 }}>{t.name}</Txt>
        <Txt tone="sub">{placeOf(room, t)}</Txt>
        <View style={{ marginTop: 8 }}><RentPill tenant={t} now={now} /></View>
      </Rise>
      <Rise i={1} style={s.actions}>
        <Quick icon="phone" label="Call" onPress={() => run(() => call(t.phone))} />
        <Quick icon="whatsapp" label="WhatsApp" onPress={() => run(() => whatsApp(t.phone))} />
        {t.emergencyPhone ? <Quick icon="phone-alert-outline" label="Emergency" onPress={() => run(() => call(t.emergencyPhone))} /> : null}
      </Rise>

      {living ? (
        <Rise i={2}>
          <Card>
            <Txt v="small" tone="sub">{owed > 0 ? 'Rent owed now' : 'Next rent'}</Txt>
            <CountUp v="hero" value={rentToCollect(t, now)} format={rupees} tone={t.nextDue < now && owed > 0 ? 'bad' : 'ink'} />
            <Txt tone="sub">{owed > 0 ? 'Due since' : 'Due'} {formatDate(t.nextDue)}{t.rentCredit > 0 ? ` · ${rupees(t.rentCredit)} part paid` : ''}</Txt>
            {partDays(t, t.nextDue) ? <Txt v="small" tone="sub">{describeMonth(t, t.nextDue)}</Txt> : null}
            <Button label="Collect rent" icon="cash-plus" style={{ marginTop: 14 }} onPress={() => collect('rent')} />
            <Button kind="quiet" label="Send WhatsApp reminder" icon="whatsapp" style={{ marginTop: 8 }} onPress={() => run(() => whatsApp(t.phone, rentMessage(t, rentToCollect(t, now), settings.propertyName)))} />
            {t.maintenanceDue > 0 ? <Row last={t.ebDue <= 0} title="Maintenance owed" sub="Tap to collect" onPress={() => collect('maintenance')} left={<IconTile icon="wrench-outline" bg={c.warnBg} color={c.warn} />} right={<Txt v="h2">{rupees(t.maintenanceDue)}</Txt>} /> : null}
            {t.ebDue > 0 ? <Row last title="Electricity owed" sub="Tap to collect" onPress={() => collect('eb')} left={<IconTile icon="flash-outline" bg={c.warnBg} color={c.warn} />} right={<Txt v="h2">{rupees(t.ebDue)}</Txt>} /> : null}
          </Card>
        </Rise>
      ) : null}

      <Section title="Details" />
      <Card style={{ paddingVertical: 4 }}>
        <Fact label="Phone" value={t.phone} />
        {t.emergencyPhone ? <Fact label="Emergency contact" value={[t.emergencyName, t.emergencyPhone].filter(Boolean).join('\n')} /> : null}
        {isProperty(room) && !t.organisation ? null : <Fact label={isProperty(room) ? 'Business' : t.idType === 'college' ? 'College' : 'Company'} value={t.organisation || 'Not given'} />}
        <Fact label="Monthly rent" value={rupees(t.rent)} />
        <Fact label="Advance" value={t.advanceHeld === t.advance ? rupees(t.advance) : `${rupees(t.advanceHeld)} held of ${rupees(t.advance)}`} />
        {t.maintenance > 0 ? <Fact label="Maintenance charge" value={rupees(t.maintenance)} /> : null}
        {t.maintenance > 0 ? <Fact label="Total advance, including maintenance" value={rupees(t.advance + t.maintenance)} /> : null}
        <Fact label="Joined" value={formatDate(t.joinDate)} />
        {t.vacatedDate ? <Fact label="Vacated" value={formatDate(t.vacatedDate)} /> : null}
        <Fact label="Reminders" value={t.reminders ? 'On' : 'Off'} last />
      </Card>
      {living && t.advanceHeld < t.advance ? <Button kind="quiet" icon="safe" label={`Collect ${rupees(t.advance - t.advanceHeld)} advance`} style={{ marginTop: 10 }} onPress={() => collect('advance')} /> : null}

      <Section title="Notes" action="Edit" onAction={() => router.push({ pathname: '/tenant/form', params: { id } })} />
      <Card><Txt tone={t.notes ? 'ink' : 'sub'} selectable>{t.notes || 'No notes.'}</Txt></Card>

      <Section title="ID proofs" action="Add" onAction={() => router.push({ pathname: '/tenant/form', params: { id } })} />
      <Card style={{ paddingVertical: 4 }}>
        {t.documents.length === 0 ? <Txt tone="sub" style={{ paddingVertical: 14 }}>No documents yet.</Txt> : t.documents.map((d, i) => (
          <Row key={d.id} last={i === t.documents.length - 1} title={docLabel(d.kind)} sub={d.name} onPress={() => openFile(d)}
            left={<IconTile icon={d.contentType === 'application/pdf' ? 'file-pdf-box' : 'image-outline'} />} right={<Icon name="chevron-right" color={c.sub} />} />
        ))}
      </Card>

      <Section title="Payments" />
      <Card style={{ paddingVertical: 4 }}>
        {!payments?.length ? <Txt tone="sub" style={{ paddingVertical: 14 }}>{payments ? 'No payments yet.' : 'Loading…'}</Txt>
          : payments.map((p, i) => <PaymentRow key={p.id} p={p} among={payments} last={i === payments.length - 1} />)}
      </Card>

      <View style={{ gap: 10, marginTop: 28 }}>
        {living ? <Button kind="danger" icon="door-open" label={isProperty(room) ? `Vacate ${room!.number}` : 'Vacate room'} onPress={() => router.push({ pathname: '/vacate', params: { tenantId: id } })} />
          : <Button kind="quiet" icon="door-closed" label="Move back in" onPress={() => router.push({ pathname: '/tenant/form', params: { id, rejoin: '1' } })} />}
        {!living && boss ? (
          <Button kind="danger" icon="trash-can-outline" label="Delete person and documents" onPress={() => confirm({
            title: `Delete ${t.name}?`, message: 'Their details, photo and ID proofs are erased for good. Payment entries stay in your accounts.', action: 'Delete',
            onConfirm: async () => {
              const files = [...t.documents, ...(t.photo ? [t.photo] : [])];
              if (await run(async () => { await deleteTenant(id); await removeFiles(files); }, 'Person deleted')) goBack();
            },
          })} />
        ) : null}
      </View>

      <Modal visible={viewing !== null} transparent animationType="fade" onRequestClose={() => setViewing(null)} statusBarTranslucent navigationBarTranslucent>
        <View style={s.viewer}>
          <Image source={viewing} style={{ flex: 1 }} contentFit="contain" transition={200} accessibilityLabel="Document" />
          <Button kind="quiet" label="Close" icon="close" onPress={() => setViewing(null)} style={{ margin: 20, marginBottom: 40 }} />
        </View>
      </Modal>
    </Page>
  );
}

function Quick({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={[s.quick, { backgroundColor: c.card, borderColor: c.line }]}>
      <Icon name={icon} color={c.good} />
      <Txt v="small">{label}</Txt>
    </Press>
  );
}

function Fact({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const c = useColors();
  return (
    <View style={[s.fact, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]}>
      <Txt tone="sub">{label}</Txt>
      <Txt v="strong" style={{ flexShrink: 1, textAlign: 'right' }} selectable>{value}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: 'center', marginBottom: 18 },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  quick: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingVertical: 13 },
  viewer: { flex: 1, backgroundColor: 'rgba(4,14,16,0.96)' },
});
