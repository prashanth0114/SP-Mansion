import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { freeBeds } from '@/lib/beds';
import { digits } from '@/lib/contact';
import { addMonths, parts, today } from '@/lib/dates';
import { createTenant, newId, updateTenant, type TenantInput } from '@/lib/db';
import { pickDocuments, pickPhotos, removeFiles, takePhoto, upload, type LocalFile } from '@/lib/files';
import { parseAmount } from '@/lib/money';
import { useStore, useTenant } from '@/lib/store';
import type { DocKind, IdType, PayMethod, StoredFile, TenantDoc } from '@/lib/types';
import { DateField } from '@/ui/date-field';
import { METHODS } from '@/ui/entries';
import { Choice, Field, Label, Toggle, useSave, type Option } from '@/ui/form';
import { Button, Empty, goBack, IconButton, IconTile, Page, Row, Section, Txt } from '@/ui/kit';
import { Avatar } from '@/ui/tenant-bits';

const ID_TYPES: Option<IdType>[] = [
  { value: 'college', label: 'College', icon: 'school-outline' },
  { value: 'work', label: 'Working', icon: 'briefcase-outline' },
  { value: 'government', label: 'Other', icon: 'card-account-details-outline' },
];
const DOC_KINDS: Option<DocKind>[] = [
  { value: 'college', label: 'College ID' }, { value: 'work', label: 'Work ID' },
  { value: 'government', label: 'Aadhaar or govt ID' }, { value: 'other', label: 'Other' },
];
export const docLabel = (k: DocKind) => DOC_KINDS.find((d) => d.value === k)!.label;
type NewDoc = LocalFile & { kind: DocKind };

export default function TenantForm() {
  const p = useLocalSearchParams<{ id?: string; roomId?: string; bed?: string; rejoin?: string }>();
  const old = useTenant(p.id);
  const { rooms, active, settings } = useStore();
  const rejoin = Boolean(p.rejoin);
  const { busy, run } = useSave();

  const startRoom = rooms.find((r) => r.id === (p.roomId ?? old?.roomId));
  const open = freeBeds(startRoom, active, p.id);
  const [f, setF] = useState({
    name: old?.name ?? '', phone: old?.phone ?? '', organisation: old?.organisation ?? '', emergencyPhone: old?.emergencyPhone ?? '', notes: old?.notes ?? '',
    rent: old ? String(old.rent) : startRoom?.defaultRent ? String(startRoom.defaultRent) : '', advance: old ? String(old.advance) : '',
  });
  const [roomId, setRoomId] = useState(startRoom?.id ?? null);
  const [bed, setBed] = useState<string | null>(p.bed ?? (old && open.includes(old.bed) ? old.bed : open[0]) ?? null);
  const [idType, setIdType] = useState<IdType>(old?.idType ?? 'work');
  const [joinDate, setJoinDate] = useState(rejoin || !old ? today() : old.joinDate);
  // Until it is chosen, the first rent falls due on the joining date.
  const [due, setDue] = useState(rejoin ? today() : (old?.nextDue ?? null));
  const [openedDue] = useState(due);
  const nextDue = due ?? joinDate;
  const [paid, setPaid] = useState(true);
  const [method, setMethod] = useState<PayMethod>('upi');
  const [reminders, setReminders] = useState(old?.reminders ?? true);
  const [photo, setPhoto] = useState<LocalFile | null>(null);
  const [kept, setKept] = useState<TenantDoc[]>(old?.documents ?? []);
  const [added, setAdded] = useState<NewDoc[]>([]);
  const [kind, setKind] = useState<DocKind>('government');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (k: keyof typeof f) => (v: string) => {
    setF((o) => ({ ...o, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  if (!rooms.length) return <Page title="Add person"><Empty icon="door" title="Add a room first" text="Every person lives in a room, so create one before adding people." /></Page>;

  const beds = freeBeds(rooms.find((r) => r.id === roomId), active, p.id);
  const roomOptions = rooms
    .filter((r) => r.id === roomId || freeBeds(r, active, p.id).length > 0)
    .map((r) => ({ value: r.id, label: r.number }));

  const chooseRoom = (next: string) => {
    const room = rooms.find((r) => r.id === next);
    setRoomId(next);
    setBed(freeBeds(room, active, p.id)[0] ?? null);
    if (!old && room?.defaultRent) put('rent')(String(room.defaultRent));
  };
  const attach = (pick: () => Promise<LocalFile[]>) => run(async () => {
    const files = await pick();
    setAdded((a) => [...a, ...files.map((x) => ({ ...x, kind }))]);
  });
  const choosePhoto = (pick: () => Promise<LocalFile[]>) => run(async () => {
    const [x] = await pick();
    if (x) setPhoto(x);
  });

  const save = async () => {
    const rent = parseAmount(f.rent);
    const advance = f.advance.trim() ? parseAmount(f.advance) : 0;
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Enter their name.';
    if (digits(f.phone).length < 10) e.phone = 'Enter a phone number with at least 10 digits.';
    if (f.emergencyPhone.trim() && digits(f.emergencyPhone).length < 10) e.emergencyPhone = 'Enter at least 10 digits, or leave it empty.';
    if (rent === null) e.rent = 'Enter the monthly rent.';
    if (advance === null) e.advance = 'Enter an amount in rupees.';
    if (!roomId) e.room = 'Choose a room.';
    else if (!bed || !beds.includes(bed)) e.room = 'Choose a free bed.';
    setErrors(e);
    if (Object.keys(e).length) return;

    const id = p.id ?? newId();
    const input: TenantInput = {
      name: f.name.trim(), phone: f.phone.trim(), organisation: f.organisation.trim(), emergencyPhone: f.emergencyPhone.trim(), notes: f.notes.trim(),
      bed: bed!, roomId: roomId!, idType, rent: rent!, advance: advance!, joinDate, nextDue, reminders,
      dueDay: parts(nextDue).d,
    };
    // Leave the due date alone unless it was edited here, so a payment saved meanwhile is not undone.
    const { nextDue: _due, dueDay: _day, ...details } = input;
    const patch = rejoin || due !== openedDue ? input : details;
    const ok = await run(async () => {
      const sent: StoredFile[] = [];
      try {
        const newPhoto = photo ? await upload(id, photo) : null;
        if (newPhoto) sent.push(newPhoto);
        const newDocs: TenantDoc[] = [];
        for (const d of added) {
          const stored = await upload(id, d);
          sent.push(stored);
          newDocs.push({ ...stored, kind: d.kind });
        }
        const files = { photo: newPhoto ?? old?.photo ?? null, documents: [...kept, ...newDocs] };
        if (old) await updateTenant(id, { ...patch, ...files, ...(rejoin ? { status: 'active' as const, vacatedDate: null, rentCredit: 0 } : {}) });
        else await createTenant(id, input, files, { amount: paid ? advance! : 0, method, roomNumber: rooms.find((r) => r.id === roomId)!.number });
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
    if (ok) goBack();
  };

  const title = rejoin ? 'Move back in' : old ? 'Edit person' : 'Add person';
  return (
    <Page title={title} footer={<Button label={old ? 'Save changes' : 'Add person'} busy={busy} onPress={save} />}>
      <View style={s.photo}>
        <Avatar name={f.name} uri={photo?.uri} path={old?.photo?.path} size={96} />
        <View style={{ flex: 1, gap: 8 }}>
          <Button kind="quiet" icon="camera-outline" label="Take photo" onPress={() => choosePhoto(() => takePhoto('Photo'))} />
          <Button kind="quiet" icon="image-outline" label="Choose photo" onPress={() => choosePhoto(() => pickPhotos('Photo', false))} />
        </View>
      </View>
      <Field label="Name" value={f.name} onChangeText={put('name')} error={errors.name} autoCapitalize="words" placeholder="Full name" />
      <Field label="Phone" value={f.phone} onChangeText={put('phone')} error={errors.phone} keyboardType="phone-pad" placeholder="98765 43210" />
      <Label label="Studying or working"><Choice options={ID_TYPES} value={idType} onChange={setIdType} /></Label>
      <Field label={idType === 'college' ? 'College' : 'Company'} value={f.organisation} onChangeText={put('organisation')} placeholder="Optional" />
      <Field label="Emergency contact" value={f.emergencyPhone} onChangeText={put('emergencyPhone')} error={errors.emergencyPhone} keyboardType="phone-pad" placeholder="Parent or guardian, optional" />

      <Section title="Room and rent" />
      <Label label="Room" error={errors.room} hint="Full rooms are hidden."><Choice scroll options={roomOptions} value={roomId} onChange={chooseRoom} /></Label>
      {roomId ? <Label label="Bed"><Choice options={beds.map((b) => ({ value: b, label: b }))} value={bed} onChange={setBed} /></Label> : null}
      <Field label="Monthly rent" value={f.rent} onChangeText={put('rent')} error={errors.rent} prefix="₹" keyboardType="decimal-pad" placeholder="6000" />
      <Field label="Advance" value={f.advance} onChangeText={put('advance')} error={errors.advance} prefix="₹" keyboardType="decimal-pad" placeholder="0"
        hint={old ? 'The agreed amount. Record money received with Collect payment.' : undefined} />
      {!old && (parseAmount(f.advance) ?? 0) > 0 ? (
        <Animated.View entering={FadeIn} exiting={FadeOut}>
          <Toggle label="Advance received" hint="Turn off if they will pay it later." value={paid} onChange={setPaid} />
          {paid ? <Label label="Received by"><Choice options={METHODS} value={method} onChange={setMethod} /></Label> : null}
        </Animated.View>
      ) : null}
      <DateField label="Joining date" value={joinDate} onChange={setJoinDate} />
      <DateField label={old ? 'Next rent due' : 'First rent due'} value={nextDue} onChange={setDue} hint="Renews on this day every month." />
      {!old && nextDue === joinDate ? (
        <Button kind="quiet" label="First month already paid? Start next month" onPress={() => setDue(addMonths(joinDate, 1))} style={{ marginBottom: 18 }} />
      ) : null}
      <Toggle label="Rent reminders" hint={settings.remindDaysBefore ? `${settings.remindDaysBefore} days before, on the day, and when late.` : 'On the day, and when late.'} value={reminders} onChange={setReminders} />

      <Section title="ID proofs" />
      <Label label="Type of document"><Choice options={DOC_KINDS} value={kind} onChange={setKind} /></Label>
      <View style={s.attach}>
        <Button kind="quiet" icon="camera-outline" label="Camera" style={{ flex: 1 }} onPress={() => attach(() => takePhoto(docLabel(kind)))} />
        <Button kind="quiet" icon="image-multiple-outline" label="Photos" style={{ flex: 1 }} onPress={() => attach(() => pickPhotos(docLabel(kind), true))} />
        <Button kind="quiet" icon="file-pdf-box" label="Files" style={{ flex: 1 }} onPress={() => attach(() => pickDocuments())} />
      </View>
      {[...kept.map((d) => ({ d, isNew: false })), ...added.map((d) => ({ d, isNew: true }))].map(({ d, isNew }) => (
        <Animated.View key={d.id} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
          <Row left={<IconTile icon={d.contentType === 'application/pdf' ? 'file-pdf-box' : 'image-outline'} />} title={docLabel(d.kind)} sub={d.name}
            action={<IconButton icon="close" label={`Remove ${d.name}`} onPress={() => (isNew ? setAdded((a) => a.filter((x) => x.id !== d.id)) : setKept((a) => a.filter((x) => x.id !== d.id)))} />} />
        </Animated.View>
      ))}
      <Txt v="small" tone="sub" style={{ marginVertical: 12 }}>JPG, PNG or PDF, up to 10 MB each. Only your staff can open them.</Txt>
      <Field label="Notes" value={f.notes} onChangeText={put('notes')} multiline placeholder="Anything worth remembering" />
    </Page>
  );
}

const s = StyleSheet.create({
  photo: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 22 },
  attach: { flexDirection: 'row', gap: 8 },
});
