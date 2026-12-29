import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatDate, monthKey, monthLong } from '@/lib/dates';
import { lastMonths, monthTotals } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { HISTORY_MONTHS, useStore } from '@/lib/store';
import type { Expense, Payment } from '@/lib/types';
import { MonthChart } from '@/ui/chart';
import { Electricity } from '@/ui/electricity';
import { CATEGORIES, PaymentRow } from '@/ui/entries';
import { Choice } from '@/ui/form';
import { Card, CountUp, Empty, IconButton, IconTile, Rise, Row, Section, Txt } from '@/ui/kit';
import { TabPage } from '@/ui/tab-page';
import { useColors } from '@/ui/theme';

type Entry = { kind: 'in'; p: Payment } | { kind: 'out'; e: Expense };

type Tab = 'expenses' | 'electricity';

export default function Accounts() {
  const c = useColors();
  const { payments, expenses, tenants, now } = useStore();
  const months = lastMonths(now, HISTORY_MONTHS);
  const [view, setView] = useState<Tab>('expenses');
  const [chosen, setChosen] = useState<string | null>(null);
  const [show, setShow] = useState<'all' | 'in' | 'out'>('all');
  const month = chosen && months.includes(chosen) ? chosen : monthKey(now);
  const at = months.indexOf(month);
  const rows = monthTotals(months, payments, expenses);
  const total = rows[at];
  // Six months fit a phone; the window slides back with the selected month.
  const end = Math.max(6, Math.min(HISTORY_MONTHS, at >= HISTORY_MONTHS - 6 ? HISTORY_MONTHS : at + 1));
  const held = tenants.reduce((n, t) => n + t.advanceHeld, 0);

  const entries: Entry[] = [
    ...(show === 'out' ? [] : payments.filter((p) => monthKey(p.date) === month).map((p) => ({ kind: 'in' as const, p }))),
    ...(show === 'in' ? [] : expenses.filter((e) => monthKey(e.date) === month).map((e) => ({ kind: 'out' as const, e }))),
  ].sort((a, b) => {
    const [x, y] = [a.kind === 'in' ? a.p : a.e, b.kind === 'in' ? b.p : b.e];
    return y.date.localeCompare(x.date) || y.createdAt - x.createdAt;
  });

  return (
    <TabPage title="Accounts" right={view === 'expenses'
      ? <IconButton icon="receipt-text-plus-outline" label="Add expense" onPress={() => router.push('/expense')} />
      : <IconButton icon="flash-outline" label="Add EB reading" onPress={() => router.push('/reading')} />}>
      <View style={{ marginBottom: 14 }}>
        <Choice options={[{ value: 'expenses', label: 'Income and expenses', icon: 'wallet-outline' }, { value: 'electricity', label: 'Electricity', icon: 'flash-outline' }]} value={view} onChange={setView} />
      </View>
      <Card style={{ marginBottom: 12, paddingVertical: 10 }}>
          <View style={s.switch}>
            <IconButton icon="chevron-left" label="Earlier month" onPress={() => at > 0 && setChosen(months[at - 1])} color={at > 0 ? c.ink : c.line} />
            <Txt v="strong">{monthLong(month)}</Txt>
            <IconButton icon="chevron-right" label="Later month" onPress={() => at < months.length - 1 && setChosen(months[at + 1])} color={at < months.length - 1 ? c.ink : c.line} />
          </View>
      </Card>
      {view === 'electricity' ? <Electricity month={month} since={`${months[0]}-01`} /> : (
      <>
      <Rise>
        <Card>
          <View style={{ alignItems: 'center', marginBottom: 14 }}>
            <Txt v="small" tone="sub">{total.net < 0 ? 'Loss' : 'Profit'}</Txt>
            <CountUp v="hero" value={total.net} format={rupees} tone={total.net < 0 ? 'bad' : 'ink'} />
          </View>
          <View style={[s.split, { borderColor: c.line }]}>
            <Figure label="Income" value={total.income} />
            <Figure label="Expenses" value={total.expense} />
          </View>
          <MonthChart rows={rows.slice(end - 6, end)} selected={month} onSelect={setChosen} />
        </Card>
      </Rise>
      <Rise i={1} style={{ marginTop: 12 }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <IconTile icon="safe" />
          <View style={{ flex: 1 }}>
            <Txt v="strong">Advance held</Txt>
            <Txt v="small" tone="sub">Owed back to tenants, so not income</Txt>
          </View>
          <Txt v="h2">{rupees(held)}</Txt>
        </Card>
      </Rise>
      <Section title="Entries" />
      <Choice options={[{ value: 'all', label: 'All' }, { value: 'in', label: 'Received' }, { value: 'out', label: 'Spent' }]} value={show} onChange={setShow} />
      {entries.length === 0 ? (
        <Empty icon="receipt-text-outline" title="Nothing recorded" text={`No entries for ${monthLong(month)}.`} />
      ) : (
        <Card style={{ marginTop: 12, paddingVertical: 4 }}>
          {entries.map((x, i) => {
            const last = i === entries.length - 1;
            if (x.kind === 'in') return <PaymentRow key={x.p.id} p={x.p} among={payments} last={last} showName />;
            const cat = CATEGORIES.find((o) => o.value === x.e.category)!;
            return (
              <Row key={x.e.id} last={last} left={<IconTile icon={cat.icon!} bg={c.warnBg} color={c.warn} />} title={cat.label}
                sub={[formatDate(x.e.date), x.e.note].filter(Boolean).join(' · ')} right={<Txt v="strong">−{rupees(x.e.amount)}</Txt>}
                onPress={() => router.push({ pathname: '/expense', params: { id: x.e.id } })} />
            );
          })}
        </Card>
      )}
      </>
      )}
    </TabPage>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return <View style={{ flex: 1, alignItems: 'center' }}><Txt v="small" tone="sub">{label}</Txt><CountUp v="h2" value={value} format={rupees} /></View>;
}

const s = StyleSheet.create({
  switch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  split: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12, marginBottom: 18 },
});
