import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { monthLong, monthShort } from '@/lib/dates';
import type { MonthTotals } from '@/lib/ledger';
import { rupees, shortRupees } from '@/lib/money';

import { tap, Txt } from './kit';
import { useColors } from './theme';

const HEIGHT = 128;

function Bar({ value, max, color, delay }: { value: number; max: number; color: string; delay: number }) {
  const still = useReducedMotion();
  const target = max > 0 ? Math.max(value > 0 ? 3 : 0, (value / max) * HEIGHT) : 0;
  const h = useSharedValue(still ? target : 0);
  useEffect(() => {
    h.set(still ? target : withDelay(delay, withSpring(target, { damping: 17, stiffness: 130 })));
  }, [target, delay, still, h]);
  const style = useAnimatedStyle(() => ({ height: Math.max(0, h.get()) }));
  return <Animated.View style={[s.bar, { backgroundColor: color }, style]} />;
}

/** Income beside expense for each month. Tapping a month selects it; the figures above show its values. */
export function MonthChart({ rows, selected, onSelect }: { rows: MonthTotals[]; selected: string; onSelect: (m: string) => void }) {
  const c = useColors();
  const max = Math.max(0, ...rows.flatMap((r) => [r.income, r.expense]));
  return (
    <View>
      <View style={s.legend}>
        <Key color={c.income} label="Income" />
        <Key color={c.expense} label="Expenses" />
        <View style={{ flex: 1 }} />
        {max > 0 ? <Txt v="small" tone="sub">Highest {shortRupees(max)}</Txt> : null}
      </View>
      <View style={[s.plot, { borderBottomColor: c.line }]}>
        {rows.map((r, i) => (
          <Pressable key={r.month} style={[s.month, r.month === selected && { backgroundColor: c.sunk }]} accessibilityRole="button" accessibilityState={{ selected: r.month === selected }}
            accessibilityLabel={`${monthLong(r.month)}: income ${rupees(r.income)}, expenses ${rupees(r.expense)}`}
            onPress={() => { tap(); onSelect(r.month); }}>
            <Bar value={r.income} max={max} color={c.income} delay={i * 50} />
            <Bar value={r.expense} max={max} color={c.expense} delay={i * 50 + 60} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {rows.map((r) => <Txt key={r.month} v="small" tone={r.month === selected ? 'ink' : 'sub'} style={s.tick}>{monthShort(r.month)}</Txt>)}
      </View>
    </View>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Txt v="small" tone="sub">{label}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  legend: { flexDirection: 'row', gap: 14, marginBottom: 14 },
  plot: { flexDirection: 'row', height: HEIGHT + 14, borderBottomWidth: 1 },
  month: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  bar: { width: 13, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  tick: { flex: 1, textAlign: 'center', marginTop: 7 },
});
