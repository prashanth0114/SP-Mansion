import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { buildingOf, freeBeds, isProperty, placeName, receiptName } from '@/lib/beds';
import { digits } from '@/lib/contact';
import { charge, dueChoices, nextDueDate, partDays, previousDueDate, shiftDue } from '@/lib/cycle';
import { formatDate, monthKey, today } from '@/lib/dates';
import { joinTenant, newId, updateTenant, type TenantInput } from '@/lib/db';
import { MAX_MB, pickDocuments, pickPhotos, removeFiles, takePhoto, upload, type LocalFile } from '@/lib/files';
import { parseAmount, rupees } from '@/lib/money';
import { useStore, useTenant } from '@/lib/store';
import type { DocKind, IdType, ISODate, Payment, PayMethod, StoredFile, TenantDoc } from '@/lib/types';
import { DateField } from '@/ui/date-field';
import { METHODS } from '@/ui/entries';
import { Choice, Field, Label, TickRow, Toggle, useSave, type Option } from '@/ui/form';
import { Button, Card, Empty, goBack, IconButton, IconTile, Page, Row, Section, Txt } from '@/ui/kit';
import { offerReceipt } from '@/ui/receipt';
import { Avatar } from '@/ui/tenant-bits';
import { useToast } from '@/ui/toast';

const ID_TYPES: Option<IdType>[] = [
  { value: 'college', label: 'Studying', icon: 'school-outline' },
  { value: 'work', label: 'Working', icon: 'briefcase-outline' },
];
const DOC_LABELS: Record<DocKind, string> = { government: 'Aadhaar card', college: 'College ID card', work: 'Company ID card', other: 'Other document' };
export const docLabel = (k: DocKind) => DOC_LABELS[k];
type NewDoc = LocalFile & { kind: DocKind };

export default function TenantForm() {
  const p = useLocalSearchParams<{ id?: string; roomId?: string; bed?: string; rejoin?: string }>();
  const old = useTenant(p.id);
  const { rooms, active, settings, now } = useStore();
  const toast = useToast();
  const rejoin = Boolean(p.rejoin);
  const { busy, run } = useSave();
  /** Adding someone, or moving a past person back in: both start a new rent cycle and take joining money. */
  const joining = !old || rejoin;

  const startRoom = rooms.find((r) => r.id === (p.roomId ?? old?.roomId));
  const open = freeBeds(startRoom, active, p.id);
  const [f, setF] = useState({
    name: old?.name ?? '', phone: old?.phone ?? '', organisation: old?.organisation ?? '', emergencyName: old?.emergencyName ?? '', emergencyPhone: old?.emergencyPhone ?? '', notes: old?.notes ?? '',
    rent: old ? String(old.rent) : startRoom?.defaultRent ? String(startRoom.defaultRent) : '', advance: old ? String(old.advance) : '',
    maintenance: old && !rejoin && old.maintenance ? String(old.maintenance) : '',
  });
  const [roomId, setRoomId] = useState(startRoom?.id ?? null);
  const [bed, setBed] = useState<string | null>(p.bed ?? (old && open.includes(old.bed) ? old.bed : open[0]) ?? null);
  // Older records may hold a third type, since removed.
  const [idType, setIdType] = useState<IdType>(old?.idType === 'college' ? 'college' : 'work');
  const [joinDate, setJoinDate] = useState(rejoin || !old ? today() : old.joinDate);
  /** Set only when picked by hand; otherwise it follows the joining date. */
  const [due, setDue] = useState<ISODate | null>(null);
  const [opened] = useState(old && !rejoin ? { joinDate: old.joinDate, cycleStart: old.cycleStart, nextDue: old.nextDue } : null);
  /** What they have handed over, item by item. */
  const [got, setGot] = useState({ rent: true, advance: true, maintenance: true });
  const tick = (k: keyof typeof got) => () => setGot((g) => ({ ...g, [k]: !g[k] }));
  const [method, setMethod] = useState<PayMethod>('upi');
  const [reminders, setReminders] = useState(old?.reminders ?? true);
  const [photo, setPhoto] = useState<LocalFile | null>(null);
  const [kept, setKept] = useState<TenantDoc[]>(old?.documents ?? []);
  const [added, setAdded] = useState<NewDoc[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (k: keyof typeof f) => (v: string) => {
    setF((o) => ({ ...o, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  if (!rooms.length) return <Page title="Add person"><Empty icon="door" title="Add a room first" text="Every person lives in a room, so create one before adding people." /></Page>;

  const place = rooms.find((r) => r.id === roomId);
  const property = isProperty(place);
  const beds = freeBeds(place, active, p.id);
  const roomOptions = rooms
    .filter((r) => r.id === roomId || freeBeds(r, active, p.id).length > 0)
    .map((r) => ({ value: r.id, label: isProperty(r) && settings.buildings.length > 1 ? `${placeName(r)}, ${buildingOf(settings.buildings, r).name}` : r.number }));

  const chooseRoom = (next: string) => {
    const room = rooms.find((r) => r.id === next);
    setRoomId(next);
    setBed(freeBeds(room, active, p.id)[0] ?? null);
    if (!old && room?.defaultRent) put('rent')(String(room.defaultRent));
  };
  const attach = (kind: DocKind, pick: () => Promise<LocalFile[]>) => run(async () => {
    const files = await pick();
    setAdded((a) => [...a, ...files.map((x) => ({ ...x, kind }))]);
    if (kind === 'government' && files.length) setErrors((e) => ({ ...e, aadhaar: '' }));
  });

  // Someone who joined in an earlier month has usually paid part of it already, so the next due date is asked for.
  const joinedEarlier = monthKey(joinDate) < monthKey(now);
  const cycleStart = opened && (joinDate === opened.joinDate || opened.cycleStart !== opened.joinDate) ? opened.cycleStart : joinDate;
  const cycle = { cycleStart, rent: parseAmount(f.rent) ?? 0 };
  const choices = opened
    ? [previousDueDate(cycle, opened.nextDue), opened.nextDue, nextDueDate(cycle, opened.nextDue)].filter((d) => d >= cycleStart)
    : dueChoices(cycle, now);
  const autoDue = opened
    ? (cycleStart === opened.cycleStart ? opened.nextDue : shiftDue(opened, cycle, opened.nextDue))
    : joinedEarlier ? choices.filter((d) => d <= now).pop() ?? joinDate : joinDate;
  const nextDue = due ?? autoDue;
  const dueOptions = [...new Set([...choices, nextDue])].sort().map((d) => ({ value: d, label: formatDate(d) }));
  const changeJoinDate = (d: ISODate) => {
    setJoinDate(d);
    setDue(null);
  };
  /** The first full month is paid now only if it is still the next thing due. */
  const firstRent = joining && nextDue === cycleStart ? cycle.rent : 0;
  const advanceNow = parseAmount(f.advance) ?? 0;
  const maintenanceNow = parseAmount(f.maintenance) ?? 0;
  const onJoining = firstRent + advanceNow + maintenanceNow;
  const received = (got.rent ? firstRent : 0) + (got.advance ? advanceNow : 0) + (got.maintenance ? maintenanceNow : 0);
  const second = nextDueDate(cycle, cycleStart);
  const choosePhoto = (pick: () => Promise<LocalFile[]>) => run(async () => {
    const [x] = await pick();
    if (x) setPhoto(x);
  });

  const save = async () => {
    const rent = parseAmount(f.rent);
    const advance = f.advance.trim() ? parseAmount(f.advance) : 0;
    const maintenance = f.maintenance.trim() ? parseAmount(f.maintenance) : 0;
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Enter their name.';
    if (digits(f.phone).length < 10) e.phone = 'Enter a phone number with at least 10 digits.';
    if (!property && !f.organisation.trim()) e.organisation = idType === 'college' ? 'Enter the college name.' : 'Enter the company name.';
    if (f.emergencyPhone.trim() && digits(f.emergencyPhone).length < 10) e.emergencyPhone = 'Enter at least 10 digits, or leave it empty.';
    if (rent === null) e.rent = 'Enter the monthly rent.';
    if (advance === null) e.advance = 'Enter an amount in rupees.';
    if (maintenance === null) e.maintenance = 'Enter an amount in rupees.';
    // People saved before Aadhaar was required can still be edited, but one that is there cannot be taken away.
    const hasAadhaar = [...kept, ...added].some((d) => d.kind === 'government');
    if (!hasAadhaar && (joining || old.documents.some((d) => d.kind === 'government'))) e.aadhaar = 'Add their Aadhaar card.';
    if (!roomId) e.room = 'Choose a room.';
    else if (!bed || !beds.includes(bed)) e.room = 'Choose a free bed.';
    setErrors(e);
    if (Object.keys(e).length) {
      toast(Object.values(e)[0], 'bad');
      return;
    }

    const id = p.id ?? newId();
    const input: TenantInput = {
      name: f.name.trim(), phone: f.phone.trim(), organisation: f.organisation.trim(), emergencyName: f.emergencyName.trim(), emergencyPhone: f.emergencyPhone.trim(), notes: f.notes.trim(),
      bed: bed!, roomId: roomId!, idType, rent: rent!, advance: advance!, maintenance: maintenance!, joinDate, cycleStart, nextDue, reminders,
    };
    const { cycleStart: _start, nextDue: _due, ...details } = input;
    const datesEdited = opened && (cycleStart !== opened.cycleStart || nextDue !== opened.nextDue);
    let payments: Payment[] = [];
    const ok = await run(async () => {
      const sent: StoredFile[] = [];
      try {
        const newPhoto = photo ? await upload(id, photo, 'photos') : null;
        if (newPhoto) sent.push(newPhoto);
        const newDocs: TenantDoc[] = [];
        for (const d of added) {
          const stored = await upload(id, d);
          sent.push(stored);
          newDocs.push({ ...stored, kind: d.kind });
        }
        const files = { photo: newPhoto ?? old?.photo ?? null, documents: [...kept, ...newDocs] };
        if (joining) {
          const money = { rent: got.rent ? firstRent : 0, advance: got.advance ? advance! : 0, maintenance: got.maintenance ? maintenance! : 0 };
          payments = await joinTenant(id, input, files, { ...money, method, roomNumber: place!.number, issuer: receiptName(settings, place) }, rejoin);
        } else await updateTenant(id, { ...details, ...files }, datesEdited ? { cycleStart, nextDue } : null);
      } catch (err) {
        await removeFiles(sent);
        throw err;
      }
      if (old) {
        const dropped: StoredFile[] = old.documents.filter((d) => !kept.some((k) => k.id === d.id));
        if (photo && old.photo) dropped.push(old.photo);
        await removeFiles(dropped);
      }
    }, old ? 'Details saved' : `${input.name} added`);
    if (!ok) return;
    goBack();
    offerReceipt(settings.propertyName, payments, toast);
  };

  const title = rejoin ? 'Move back in' : old ? 'Edit person' : 'Add person';
  return (
    <Page title={title} footer={<Button label={old ? 'Save changes' : 'Add person'} busy={busy} onPress={save} />}>
      <View style={s.photo}>
        <Avatar name={f.name} uri={photo?.uri} path={old?.photo?.path} size={96} />
        <View style={{ flex: 1, gap: 8 }}>
          <Button kind="quiet" icon="camera-outline" label="Take photo" onPress={() => choosePhoto(() => takePhoto('Photo', true))} />
          <Button kind="quiet" icon="image-outline" label="Choose photo" onPress={() => choosePhoto(() => pickPhotos('Photo', true))} />
        </View>
      </View>
      <Field label="Name" value={f.name} onChangeText={put('name')} error={errors.name} autoCapitalize="words" placeholder="Full name" />
      <Field label="Phone" value={f.phone} onChangeText={put('phone')} error={errors.phone} keyboardType="phone-pad" placeholder="98765 43210" />
      {property ? (
        <Field label="Business name" value={f.organisation} onChangeText={put('organisation')} placeholder="Optional" />
      ) : (
        <>
          <Label label="Studying or working"><Choice options={ID_TYPES} value={idType} onChange={(v) => { setIdType(v); setErrors((e) => ({ ...e, organisation: '' })); }} /></Label>
          <Field label={idType === 'college' ? 'College name' : 'Company name'} value={f.organisation} onChangeText={put('organisation')} error={errors.organisation} autoCapitalize="words"
            placeholder={idType === 'college' ? 'Where they study' : 'Where they work'} />
        </>
      )}
      <Field label="Emergency contact name" value={f.emergencyName} onChangeText={put('emergencyName')} autoCapitalize="words" placeholder="Parent or guardian, optional" />
      <Field label="Emergency contact phone" value={f.emergencyPhone} onChangeText={put('emergencyPhone')} error={errors.emergencyPhone} keyboardType="phone-pad" placeholder="Optional" />

      <Section title="Place and rent" />
      <Label label="Room or property" error={errors.room} hint="Full rooms are hidden."><Choice scroll options={roomOptions} value={roomId} onChange={chooseRoom} /></Label>
      {roomId && !property ? <Label label="Bed"><Choice options={beds.map((b) => ({ value: b, label: b }))} value={bed} onChange={setBed} /></Label> : null}
      <Field label="Monthly rent" value={f.rent} onChangeText={put('rent')} error={errors.rent} prefix="₹" keyboardType="decimal-pad" placeholder="6000" />
      <Field label="Advance" value={f.advance} onChangeText={put('advance')} error={errors.advance} prefix="₹" keyboardType="decimal-pad" placeholder="0"
        hint={old ? 'The agreed amount. Record money received with Collect payment.' : undefined} />
      <Field label="Maintenance charge" value={f.maintenance} onChangeText={put('maintenance')} error={errors.maintenance} prefix="₹" keyboardType="decimal-pad" placeholder="0" hint="Optional. Taken once, on joining." />
      <DateField label="Joining date" value={joinDate} onChange={changeJoinDate} />
      {opened || joinedEarlier ? (
        <Label label="Next rent due" hint={joining ? 'Choose the first rent they have not paid yet.' : 'Rent is due on the 1st of every month.'}>
          <Choice options={dueOptions} value={nextDue} onChange={setDue} />
        </Label>
      ) : null}
      {joining && onJoining > 0 ? (
        <>
          <Label label="Paid on joining" hint="Tick what they have paid. Collect the rest later with Collect payment.">
            <Card style={{ paddingVertical: 6 }}>
              {firstRent > 0 ? <TickRow on={got.rent} onPress={tick('rent')} title="First month rent" sub={`From ${formatDate(cycleStart)}, one full month`} amount={rupees(firstRent)} /> : null}
              {advanceNow > 0 ? <TickRow on={got.advance} onPress={tick('advance')} title="Advance" sub="Refundable" amount={rupees(advanceNow)} /> : null}
              {maintenanceNow > 0 ? <TickRow on={got.maintenance} onPress={tick('maintenance')} title="Maintenance charge" sub="Not refundable" amount={rupees(maintenanceNow)} /> : null}
              {advanceNow > 0 && maintenanceNow > 0 ? (
                <Row title="Total advance" sub="Including maintenance charge" right={<Txt v="strong">{rupees(advanceNow + maintenanceNow)}</Txt>} />
              ) : null}
              <Row title="Total to pay" right={<Txt v="h2">{rupees(onJoining)}</Txt>} />
              <Row last title={received === onJoining ? 'All received' : `Received ${rupees(received)}`}
                right={received === onJoining ? undefined : <Txt v="strong" tone="bad">{rupees(onJoining - received)} left</Txt>} />
            </Card>
          </Label>
          {received > 0 ? (
            <Animated.View entering={FadeIn} exiting={FadeOut}><Label label="Received by"><Choice options={METHODS} value={method} onChange={setMethod} /></Label></Animated.View>
          ) : null}
        </>
      ) : null}
      {firstRent > 0 ? (
        <Card style={{ marginBottom: 18, paddingVertical: 4 }}>
          <Row last title={`Next rent on ${formatDate(second)}`} right={<Txt v="strong">{rupees(charge(cycle, second))}</Txt>}
            sub={partDays(cycle, second) ? `${partDays(cycle, second)} days left in the month. Full rent from ${formatDate(nextDueDate(cycle, second))}.` : 'Full rent on the 1st of every month.'} />
        </Card>
      ) : null}
      <Toggle label="Rent reminders" hint={settings.remindDaysBefore ? `${settings.remindDaysBefore} days before, on the day, and when late.` : 'On the day, and when late.'} value={reminders} onChange={setReminders} />

      <Section title="ID proofs" />
      {(['government', property ? 'other' : idType] as DocKind[]).map((kind) => (
        <Label key={kind} label={kind === 'government' ? 'Aadhaar card' : `${docLabel(kind)} (optional)`} error={kind === 'government' ? errors.aadhaar : undefined}
          hint={kind === 'government' ? 'Required. Add the front and back.' : kind === 'other' ? 'Such as the rent agreement.' : undefined}>
          <View style={s.attach}>
            <Button kind="quiet" icon="camera-outline" label="Camera" style={{ flex: 1 }} onPress={() => attach(kind, () => takePhoto(docLabel(kind)))} />
            <Button kind="quiet" icon="image-multiple-outline" label="Photos" style={{ flex: 1 }} onPress={() => attach(kind, () => pickPhotos(docLabel(kind)))} />
            <Button kind="quiet" icon="file-pdf-box" label="Files" style={{ flex: 1 }} onPress={() => attach(kind, pickDocuments)} />
          </View>
        </Label>
      ))}
      {[...kept.map((d) => ({ d, isNew: false })), ...added.map((d) => ({ d, isNew: true }))].map(({ d, isNew }) => (
        <Animated.View key={d.id} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
          <Row left={<IconTile icon={d.contentType === 'application/pdf' ? 'file-pdf-box' : 'image-outline'} />} title={docLabel(d.kind)} sub={d.name}
            action={<IconButton icon="close" label={`Remove ${d.name}`} onPress={() => (isNew ? setAdded((a) => a.filter((x) => x.id !== d.id)) : setKept((a) => a.filter((x) => x.id !== d.id)))} />} />
        </Animated.View>
      ))}
      <Txt v="small" tone="sub" style={{ marginVertical: 12 }}>Photos are made smaller before upload. PDFs can be up to {MAX_MB} MB. Staff cannot see them, only managers and owners.</Txt>
      <Field label="Notes" value={f.notes} onChangeText={put('notes')} multiline placeholder="Anything worth remembering" />
    </Page>
  );
}

const s = StyleSheet.create({
  photo: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 22 },
  attach: { flexDirection: 'row', gap: 8 },
});
