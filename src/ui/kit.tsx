import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, lamp, useColors } from './theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const c = useColors();
  return <MaterialCommunityIcons name={name} size={size} color={color ?? c.ink} />;
}

const variants = StyleSheet.create({
  hero: { fontFamily: font.display, fontSize: 38, lineHeight: 44, letterSpacing: -0.8 },
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  h2: { fontFamily: font.title, fontSize: 19, lineHeight: 25, letterSpacing: -0.2 },
  body: { fontFamily: font.body, fontSize: 15.5, lineHeight: 22 },
  strong: { fontFamily: font.bold, fontSize: 15.5, lineHeight: 22 },
  small: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
});
type Tone = 'ink' | 'sub' | 'good' | 'bad' | 'warn';

export function Txt({ v = 'body', tone = 'ink', color, style, ...rest }:
  TextProps & { v?: keyof typeof variants; tone?: Tone; color?: string; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[variants[v], { color: color ?? c[tone] }, style]} />;
}

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};
export const buzz = (ok: boolean) => {
  if (Platform.OS === 'web') return;
  const t = Haptics.NotificationFeedbackType;
  Haptics.notificationAsync(ok ? t.Success : t.Error).catch(() => {});
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Everything tappable springs under the finger. */
export function Press({ style, onPress, children, ...rest }:
  Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      onPressIn={() => scale.set(withSpring(0.96, { damping: 20, stiffness: 420 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 12, stiffness: 320 }))}
      onPress={(e) => { tap(); onPress?.(e); }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}

/** Staggered entrance for list items and page sections. */
export function Rise({ i = 0, style, children }: { i?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 10) * 45).springify().damping(18).stiffness(160)} layout={LinearTransition.springify().damping(20)} style={style}>
      {children}
    </Animated.View>
  );
}

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const c = useColors();
  return <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }, style]}>{children}</View>;
}

export function Button({ label, icon, kind = 'primary', busy, disabled, onPress, style }: {
  label: string; icon?: IconName; kind?: 'primary' | 'quiet' | 'danger'; busy?: boolean; disabled?: boolean;
  onPress: () => void; style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const color = kind === 'primary' ? '#1B1300' : kind === 'danger' ? c.bad : c.ink;
  const off = disabled || busy;
  return (
    <Press onPress={onPress} disabled={off} accessibilityState={{ disabled: off, busy }} accessibilityLabel={label}
      style={[s.button, kind !== 'primary' && { backgroundColor: kind === 'danger' ? c.badBg : c.sunk }, off && { opacity: 0.55 }, style]}>
      {kind === 'primary' && <LinearGradient colors={[lamp.top, lamp.base]} style={StyleSheet.absoluteFill} />}
      {busy ? <ActivityIndicator color={color} /> : icon ? <Icon name={icon} size={20} color={color} /> : null}
      <Txt v="strong" color={color} numberOfLines={1}>{label}</Txt>
    </Press>
  );
}

export function IconButton({ icon, label, onPress, color, bg }: { icon: IconName; label: string; onPress: () => void; color?: string; bg?: string }) {
  const c = useColors();
  return (
    <Press onPress={onPress} accessibilityLabel={label} hitSlop={6} style={[s.iconButton, { backgroundColor: bg ?? c.card, borderColor: bg ? 'transparent' : c.line }]}>
      <Icon name={icon} size={21} color={color} />
    </Press>
  );
}

export function Pill({ label, tone }: { label: string; tone: 'good' | 'bad' | 'warn' | 'sub' }) {
  const c = useColors();
  const bg = { good: c.goodBg, bad: c.badBg, warn: c.warnBg, sub: c.sunk }[tone];
  const icon = ({ good: 'check-circle', bad: 'alert-circle', warn: 'clock-outline', sub: 'circle-outline' } as const)[tone];
  return (
    <View style={[s.pill, { backgroundColor: bg }]}>
      <Icon name={icon} size={13} color={c[tone]} />
      <Txt v="small" tone={tone} numberOfLines={1}>{label}</Txt>
    </View>
  );
}

export function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View style={s.section}>
      <Txt v="h2" accessibilityRole="header">{title}</Txt>
      {action && onAction ? (
        <Pressable onPress={() => { tap(); onAction(); }} hitSlop={12} accessibilityRole="button">
          <Txt v="strong" color={c.good}>{action}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `right` is part of the row's own button; `action` is a separate button beside it. */
export function Row({ left, title, sub, right, action, onPress, last }: {
  left?: ReactNode; title: string; sub?: string; right?: ReactNode; action?: ReactNode; onPress?: () => void; last?: boolean;
}) {
  const c = useColors();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, gap: 1 }}>
        <Txt v="strong" numberOfLines={1}>{title}</Txt>
        {sub ? <Txt v="small" tone="sub" numberOfLines={2}>{sub}</Txt> : null}
      </View>
      {right}
    </>
  );
  return (
    <View style={[s.rowBox, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]}>
      {onPress ? <Press onPress={onPress} style={s.row}>{body}</Press> : <View style={s.row}>{body}</View>}
      {action}
    </View>
  );
}

export function IconTile({ icon, color, bg }: { icon: IconName; color?: string; bg?: string }) {
  const c = useColors();
  return <View style={[s.tile, { backgroundColor: bg ?? c.sunk }]}><Icon name={icon} size={20} color={color} /></View>;
}

export function Empty({ icon, title, text, action, onAction }: { icon: IconName; title: string; text: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <Rise style={s.empty}>
      <View style={[s.emptyIcon, { backgroundColor: c.warnBg }]}><Icon name={icon} size={30} color={c.warn} /></View>
      <Txt v="h2" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt tone="sub" style={{ textAlign: 'center', maxWidth: 300 }}>{text}</Txt>
      {action && onAction ? <Button label={action} onPress={onAction} style={{ marginTop: 10, paddingHorizontal: 26 }} /> : null}
    </Rise>
  );
}

/** Numbers roll to their value instead of jumping. */
export function CountUp({ value, format, ...rest }: { value: number; format: (n: number) => string } & Omit<ComponentProps<typeof Txt>, 'children'>) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(still ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (still) return;
    const start = from.current;
    const t0 = Date.now();
    let frame = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 700);
      const next = start + (value - start) * (1 - (1 - k) ** 3);
      from.current = next;
      setShown(next);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  return <Txt {...rest} accessibilityLabel={format(value)}>{format(still ? value : shown)}</Txt>;
}

/** A pushed or modal screen: back button, title, scrolling body and an optional fixed footer. */
export function Page({ title, right, footer, children }: { title: string; right?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[s.header, { paddingTop: inset.top + 10 }]}>
        <IconButton icon="arrow-left" label="Back" onPress={goBack} />
        <Txt v="h2" numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
        {right}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.pageBody, { paddingBottom: footer ? 24 : inset.bottom + 32 }]}>
        {children}
      </ScrollView>
      {footer ? <View style={[s.footer, { paddingBottom: inset.bottom + 14, backgroundColor: c.bg, borderTopColor: c.line }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

const s = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  button: { minHeight: 54, borderRadius: 18, overflow: 'hidden', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  iconButton: { width: 44, height: 44, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 26, marginBottom: 12 },
  rowBox: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  row: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12, minHeight: 64 },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 44, paddingHorizontal: 20 },
  emptyIcon: { width: 66, height: 72, borderTopLeftRadius: 33, borderTopRightRadius: 33, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingBottom: 10 },
  pageBody: { paddingHorizontal: 18, paddingTop: 8, width: '100%', maxWidth: 680, alignSelf: 'center' },
  footer: { paddingHorizontal: 18, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, width: '100%', maxWidth: 680, alignSelf: 'center' },
});
