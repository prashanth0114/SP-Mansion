import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { FadeIn, FadeOut, interpolateColor, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';

import { friendlyError } from '@/lib/errors';

import { buzz, Icon, Press, Txt, type IconName } from './kit';
import { font, lamp, useColors } from './theme';
import { useToast } from './toast';

export function Label({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 7, marginBottom: 18 }}>
      <Txt v="strong">{label}</Txt>
      {children}
      {error ? (
        <Animated.View entering={FadeIn} exiting={FadeOut}><Txt v="small" tone="bad" accessibilityLiveRegion="polite">{error}</Txt></Animated.View>
      ) : hint ? <Txt v="small" tone="sub">{hint}</Txt> : null}
    </View>
  );
}

export function Field({ label, error, hint, prefix, multiline, ...input }: TextInputProps & { label: string; error?: string; hint?: string; prefix?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  const focus = useDerivedValue(() => withTiming(focused ? 1 : 0, { duration: 160 }));
  const rest = error ? c.bad : c.line;
  const box = useAnimatedStyle(() => ({ borderColor: interpolateColor(focus.get(), [0, 1], [rest, lamp.base]) }));
  return (
    <Label label={label} error={error} hint={hint}>
      <Animated.View style={[s.input, { backgroundColor: c.card }, box]}>
        {prefix ? <Txt v="strong" tone="sub">{prefix}</Txt> : null}
        <TextInput {...input} multiline={multiline} accessibilityLabel={label} placeholderTextColor={c.sub} selectionColor={lamp.deep}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={[s.text, { color: c.ink }, multiline && { minHeight: 84, textAlignVertical: 'top', paddingTop: 14 }, { outlineStyle: 'none' } as object]} />
      </Animated.View>
    </Label>
  );
}

export type Option<T extends string> = { value: T; label: string; icon?: IconName };

export function Choice<T extends string>({ options, value, onChange, scroll }: { options: Option<T>[]; value: T | null; onChange: (v: T) => void; scroll?: boolean }) {
  const chips = options.map((o) => <Chip key={o.value} label={o.label} icon={o.icon} on={o.value === value} onPress={() => onChange(o.value)} />);
  return scroll
    ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">{chips}</ScrollView>
    : <View style={s.wrap}>{chips}</View>;
}

export function Chip({ label, icon, on, onPress }: { label: string; icon?: IconName; on: boolean; onPress: () => void }) {
  const c = useColors();
  const k = useDerivedValue(() => withTiming(on ? 1 : 0, { duration: 180 }));
  const [from, line] = [c.card, c.line];
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(k.get(), [0, 1], [from, lamp.base]),
    borderColor: interpolateColor(k.get(), [0, 1], [line, lamp.base]),
  }));
  const color = on ? '#1B1300' : c.ink;
  return (
    <Press onPress={onPress} accessibilityState={{ selected: on }} accessibilityLabel={label}>
      <Animated.View style={[s.chip, box]}>
        {icon ? <Icon name={icon} size={17} color={color} /> : null}
        <Txt v="strong" color={color}>{label}</Txt>
      </Animated.View>
    </Press>
  );
}

/** An amount with a tick box in front of it. */
export function TickRow({ on, onPress, title, sub, amount }: { on: boolean; onPress: () => void; title: string; sub?: string; amount: string }) {
  const c = useColors();
  return (
    <Press onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${title}, ${amount}`} style={[s.tick, { borderBottomColor: c.line }]}>
      <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={26} color={on ? c.good : c.sub} />
      <View style={{ flex: 1 }}>
        <Txt v="strong">{title}</Txt>
        {sub ? <Txt v="small" tone="sub">{sub}</Txt> : null}
      </View>
      <Txt v="strong">{amount}</Txt>
    </Press>
  );
}

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={s.toggle}>
      <View style={{ flex: 1 }}>
        <Txt v="strong">{label}</Txt>
        {hint ? <Txt v="small" tone="sub">{hint}</Txt> : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: lamp.base, false: c.line }} thumbColor="#FFFFFF" />
    </View>
  );
}

/** Runs a save once at a time, then reports the result. Returns whether it worked. */
export function useSave() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await work();
      buzz(true);
      if (done) toast(done);
      return true;
    } catch (e) {
      buzz(false);
      toast(friendlyError(e), 'bad');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

const s = StyleSheet.create({
  input: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 15 },
  text: { flex: 1, minWidth: 0, minHeight: 50, fontFamily: font.medium, fontSize: 16, paddingVertical: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, minHeight: 44 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
});
