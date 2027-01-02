import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth, useMember, useOffice } from '@/lib/auth';
import { buildingIdOf, placeName } from '@/lib/beds';
import { monthKey, monthLong, relativeDue } from '@/lib/dates';
import { monthTotals, rentOwed, rentToCollect, upcomingRent } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { ROLE_LABEL } from '@/lib/roles';
import { useStore } from '@/lib/store';
import { Facade } from '@/ui/facade';
import { Button, Card, CountUp, Empty, IconButton, Press, Rise, Row, Section, Txt } from '@/ui/kit';
import { TabPage } from '@/ui/tab-page';
import { Avatar } from '@/ui/tenant-bits';
import { alarm, lamp, night, useColors } from '@/ui/theme';

export default function Home() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const auth = useAuth();
  const { role } = useMember();
  const office = useOffice();
  const { ready, rooms, active, payments, expenses, settings, now } = useStore();

  const month = monthKey(now);
  const [totals] = monthTotals([month], payments, expenses);
  const late = new Set(active.filter((t) => t.nextDue < now && rentOwed(t, now) > 0).map((t) => t.id));
  const upcoming = upcomingRent(active, now);
  const toCollect = upcoming.reduce((n, t) => n + rentToCollect(t, now), 0);
  const ebDue = active.filter((t) => t.ebDue > 0);
  const buildings = settings.buildings.map((b) => ({ ...b, rooms: rooms.filter((r) => buildingIdOf(r) === b.id) })).filter((b) => b.rooms.length > 0);
  const name = auth.status === 'ready' ? auth.name : '';

  const sky = (
    <LinearGradient colors={[night.sky, night.low]} style={[s.sky, { paddingTop: inset.top + 14 }]}>
      <StatusBar style="light" />
      <View style={s.inner}>
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Txt v="h2" color={night.text} numberOfLines={1}>{name}</Txt>
            <Txt v="small" color={night.dim}>{ROLE_LABEL[role]}</Txt>
          </View>
          <IconButton icon="cog-outline" label="Settings" color={night.text} bg="rgba(234,243,241,0.1)" onPress={() => router.push('/settings')} />
        </View>
        {ready && buildings.length > 0 ? (
          <>
            {buildings.map((b) => <Facade key={b.id} name={b.name} rooms={b.rooms} tenants={active} lateIds={late} />)}
            <View style={s.legend}>
              <Key color={lamp.base} label="Occupied" />
              {office ? <Key color={alarm.base} label="Rent overdue" /> : null}
              <Key color={night.pane} label="Vacant" />
            </View>
          </>
        ) : null}
      </View>
    </LinearGradient>
  );

  return (
    <TabPage top={sky}>
      {rooms.length === 0 && !office ? (
        <Empty icon="door" title="Nothing here yet" text="Rooms appear here once the owner’s phone has shared them." />
      ) : rooms.length === 0 ? (
        <Empty icon="door" title="Start with your first room" text="Add a room with its beds and EB meter. Then add the people who live there." action="Add room" onAction={() => router.push('/room/form')} />
      ) : !office ? (
        <Button kind="quiet" icon="account-group-outline" label={`See all ${active.length} people`} style={{ marginTop: 18 }} onPress={() => router.navigate('/people')} />
      ) : (
        <>
          <Section title="Upcoming rent" />
          <Rise>
            <Card>
              <Txt v="small" tone="sub">To collect, overdue and next 7 days</Txt>
              <CountUp v="hero" value={toCollect} format={rupees} />
              {upcoming.length === 0 ? (
                <Txt tone="sub" style={{ marginTop: 4 }}>Nobody owes rent this week.</Txt>
              ) : (
                <View style={{ marginTop: 8 }}>
                  {upcoming.slice(0, 6).map((t, i, list) => (
                    <Row key={t.id} last={i === list.length - 1} title={t.name}
                      sub={`${placeName(rooms.find((r) => r.id === t.roomId))} · ${relativeDue(t.nextDue, now)}`}
                      onPress={() => router.push({ pathname: '/tenant/[id]', params: { id: t.id } })}
                      left={<Avatar name={t.name} path={t.photo?.path} />}
                      action={
                        <Press accessibilityLabel={`Collect ${rupees(rentToCollect(t, now))} from ${t.name}`} style={[s.collect, { backgroundColor: late.has(t.id) ? c.badBg : c.warnBg }]}
                          onPress={() => router.push({ pathname: '/collect', params: { tenantId: t.id } })}>
                          <Txt v="strong" color={late.has(t.id) ? c.bad : c.warn}>{rupees(rentToCollect(t, now))}</Txt>
                        </Press>
                      } />
                  ))}
                  {upcoming.length > 6 ? <Button kind="quiet" label={`See all ${upcoming.length}`} style={{ marginTop: 12 }} onPress={() => router.navigate({ pathname: '/people', params: { filter: 'due', at: String(Date.now()) } })} /> : null}
                </View>
              )}
            </Card>
          </Rise>

          {ebDue.length ? (
            <Rise i={1} style={{ marginTop: 12 }}>
              <Press onPress={() => router.navigate({ pathname: '/people', params: { filter: 'due', at: String(Date.now()) } })}>
                <Card style={s.eb}>
                  <View style={{ flex: 1 }}>
                    <Txt v="strong">Electricity to collect</Txt>
                    <Txt v="small" tone="sub">{ebDue.length} {ebDue.length === 1 ? 'person' : 'people'}</Txt>
                  </View>
                  <Txt v="h2">{rupees(ebDue.reduce((n, t) => n + t.ebDue, 0))}</Txt>
                </Card>
              </Press>
            </Rise>
          ) : null}

          <Section title={monthLong(month)} action="Accounts" onAction={() => router.navigate('/accounts')} />
          <Rise i={2}>
            <Card>
              <Txt v="small" tone="sub">{totals.net < 0 ? 'Loss so far' : 'Profit so far'}</Txt>
              <CountUp v="h1" value={totals.net} format={rupees} tone={totals.net < 0 ? 'bad' : 'ink'} />
              <View style={[s.split, { borderTopColor: c.line }]}>
                <View style={{ flex: 1 }}><Txt v="small" tone="sub">Income</Txt><Txt v="h2">{rupees(totals.income)}</Txt></View>
                <View style={{ flex: 1 }}><Txt v="small" tone="sub">Expenses</Txt><Txt v="h2">{rupees(totals.expense)}</Txt></View>
              </View>
            </Card>
          </Rise>
        </>
      )}
    </TabPage>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 9, height: 10, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderRadius: 1, backgroundColor: color, borderWidth: 1, borderColor: night.line }} />
      <Txt v="small" color={night.dim}>{label}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  sky: { paddingHorizontal: 18, paddingBottom: 18, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  inner: { width: '100%', maxWidth: 644, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center' },
  legend: { flexDirection: 'row', gap: 18, justifyContent: 'center', marginTop: 14 },
  collect: { minHeight: 40, justifyContent: 'center', borderRadius: 13, paddingHorizontal: 13 },
  eb: { flexDirection: 'row', alignItems: 'center' },
  split: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 14 },
});
