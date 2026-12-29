import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { placeName } from '@/lib/beds';
import { formatDate, monthKey, monthLong } from '@/lib/dates';
import { rupees } from '@/lib/money';
import { useReadings, useStore } from '@/lib/store';

import { Button, Card, CountUp, Empty, Icon, Press, Rise, Row, Section, Txt } from './kit';
import { lamp, useColors } from './theme';

const units = (n: number) => String(Math.round(n * 100) / 100);

/** Every meter for one month: what was read, how the bill was worked out, and what is still unread. */
export function Electricity({ month, since }: { month: string; since: string }) {
  const c = useColors();
  const { rooms, active, tenants, payments, expenses, now } = useStore();
  const { rows, error } = useReadings(since);
  if (error) return <Empty icon="cloud-alert" title="Could not load the readings" text={error} />;
  if (!rows) return <ActivityIndicator size="large" color={lamp.base} style={{ marginTop: 40 }} accessibilityLabel="Loading" />;

  const readings = rows.filter((r) => monthKey(r.date) === month)
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }) || b.createdAt - a.createdAt);
  const billed = readings.reduce((n, r) => n + r.amount, 0);
  const sum = (list: { amount: number; date: string }[]) => list.filter((x) => monthKey(x.date) === month).reduce((n, x) => n + x.amount, 0);
  const received = sum(payments.filter((p) => p.type === 'eb'));
  const paidOut = sum(expenses.filter((e) => e.category === 'electricity'));
  const owed = active.reduce((n, t) => n + Math.max(0, t.ebDue), 0);
  const current = month === monthKey(now);
  const unread = current ? rooms.filter((r) => !readings.some((x) => x.roomId === r.id)) : [];
  const nameOf = (id: string) => tenants.find((t) => t.id === id)?.name ?? 'Someone who left';

  return (
    <>
      <Rise>
        <Card>
          <Txt v="small" tone="sub">Billed to tenants</Txt>
          <CountUp v="hero" value={billed} format={rupees} />
          <Txt tone="sub">{units(readings.reduce((n, r) => n + r.units, 0))} units from {readings.length} reading{readings.length === 1 ? '' : 's'}</Txt>
          <View style={[s.split, { borderTopColor: c.line }]}>
            <View style={{ flex: 1 }}><Txt v="small" tone="sub">Received</Txt><Txt v="h2">{rupees(received)}</Txt></View>
            <View style={{ flex: 1 }}><Txt v="small" tone="sub">EB bill paid</Txt><Txt v="h2">{rupees(paidOut)}</Txt></View>
          </View>
          {owed > 0 ? <Txt v="small" tone="warn" style={{ marginTop: 12 }}>{rupees(owed)} still to collect from tenants, all months together.</Txt> : null}
          <Button icon="flash-outline" label="Add reading" style={{ marginTop: 14 }} onPress={() => router.push('/reading')} />
        </Card>
      </Rise>

      {unread.length ? (
        <>
          <Section title="Not read this month" />
          <Card style={{ paddingVertical: 4 }}>
            {unread.map((r, i) => (
              <Row key={r.id} last={i === unread.length - 1} title={placeName(r)} sub={`Last reading ${r.lastReading} on ${formatDate(r.lastReadingDate)}`}
                right={<Icon name="chevron-right" color={c.sub} />} onPress={() => router.push({ pathname: '/reading', params: { roomId: r.id } })} />
            ))}
          </Card>
        </>
      ) : null}

      <Section title="Readings" />
      {readings.length === 0 ? <Empty icon="flash-outline" title="No readings" text={`Nothing was read in ${monthLong(month)}.`} /> : readings.map((r, i) => {
        const room = rooms.find((x) => x.id === r.roomId);
        const shares = Object.entries(r.shares);
        return (
          <Rise key={r.id} i={i} style={{ marginBottom: 10 }}>
            <Press disabled={!room} onPress={() => router.push({ pathname: '/room/[id]', params: { id: r.roomId } })}>
              <Card>
                <View style={s.line}>
                  <Txt v="h2" style={{ flex: 1 }}>{room ? placeName(room) : r.roomNumber}</Txt>
                  <Txt v="h2">{rupees(r.amount)}</Txt>
                </View>
                <Txt v="small" tone="sub">{formatDate(r.previousDate)} to {formatDate(r.date)}</Txt>
                <Txt style={{ marginTop: 8 }}>{r.current} − {r.previous} = {units(r.units)} units</Txt>
                <Txt>{units(r.units)} × ₹{r.rate} = {rupees(r.amount)}</Txt>
                <View style={[s.shares, { borderTopColor: c.line }]}>
                  {shares.length === 0 ? <Txt v="small" tone="sub">The room was empty, so nobody was charged.</Txt> : shares.map(([id, share]) => (
                    <View key={id} style={s.line}>
                      <Txt v="small" tone="sub" numberOfLines={1} style={{ flex: 1 }}>{nameOf(id)}</Txt>
                      <Txt v="small">{rupees(share)}</Txt>
                    </View>
                  ))}
                </View>
              </Card>
            </Press>
          </Rise>
        );
      })}
    </>
  );
}

const s = StyleSheet.create({
  split: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shares: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 10, paddingTop: 10, gap: 4 },
});
