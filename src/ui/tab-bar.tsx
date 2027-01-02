import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInDown, useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOffice } from '@/lib/auth';

import { Icon, IconTile, Press, tap, Txt, type IconName } from './kit';
import { lamp, night, useColors } from './theme';

const TABS: Record<string, { label: string; on: IconName; off: IconName; slot: number }> = {
  index: { label: 'Home', on: 'home-variant', off: 'home-variant-outline', slot: 0 },
  rooms: { label: 'Rooms', on: 'door-open', off: 'door', slot: 1 },
  people: { label: 'People', on: 'account-group', off: 'account-group-outline', slot: 3 },
  accounts: { label: 'Accounts', on: 'wallet', off: 'wallet-outline', slot: 4 },
};
const ACTIONS: { label: string; sub: string; icon: IconName; href: Href }[] = [
  { label: 'Collect payment', sub: 'Rent, electricity, advance or maintenance', icon: 'cash-plus', href: '/collect' },
  { label: 'Add person', sub: 'Room, rent, photo and ID proofs', icon: 'account-plus-outline', href: '/tenant/form' },
  { label: 'EB reading', sub: 'Work out the bill and split it', icon: 'flash-outline', href: '/reading' },
  { label: 'Add expense', sub: 'Repairs, salary, water and more', icon: 'receipt-text-outline', href: '/expense' },
  { label: 'Add property', sub: 'Mansion room, shop, house or other', icon: 'door', href: '/room/form' },
  { label: 'WhatsApp message', sub: 'To everyone, a floor, or who owes rent', icon: 'whatsapp', href: '/message' },
];

/** Room to leave at the end of a tab's scrolling content. */
export const TAB_SPACE = 116;

export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const inset = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const office = useOffice();
  // Staff have three tabs and no add button, so the last one moves up a place.
  const slotOf = (name: string) => (office || name !== 'people' ? TABS[name]?.slot ?? 0 : 2);
  const slot = slotOf(state.routes[state.index].name);
  const cell = width / (office ? 5 : 3);
  const x = useDerivedValue(() => withSpring(slot * cell, { damping: 17, stiffness: 190 }));
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  const tab = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return null;
    const t = TABS[name];
    const on = slotOf(name) === slot;
    return (
      <Press key={name} style={s.tab} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => navigateToTab(route.key)}>
        <Icon name={on ? t.on : t.off} size={24} color={on ? lamp.base : night.dim} />
        <Txt v="small" color={on ? lamp.top : night.dim} style={{ fontSize: 11.5, lineHeight: 15 }}>{t.label}</Txt>
      </Press>
    );
  };

  return (
    <View style={[s.dock, { paddingBottom: Math.max(inset.bottom, 12) }]} pointerEvents="box-none">
      <View style={s.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {cell > 0 ? (
          <Animated.View style={[s.light, { width: cell }, light]} pointerEvents="none">
            <View style={s.lamp} />
            <LinearGradient colors={['rgba(255,185,56,0.28)', 'rgba(255,185,56,0)']} style={s.beam} />
          </Animated.View>
        ) : null}
        {tab('index')}
        {tab('rooms')}
        {office ? (
          <View style={s.tab}>
            <Press onPress={() => setOpen(true)} accessibilityLabel="Add" style={s.plus}>
              <LinearGradient colors={[lamp.top, lamp.deep]} style={StyleSheet.absoluteFill} />
              <Icon name="plus" size={28} color="#1B1300" />
            </Press>
          </View>
        ) : null}
        {tab('people')}
        {office ? tab('accounts') : null}
      </View>
      <QuickAdd open={open} close={() => setOpen(false)} />
    </View>
  );
}

function QuickAdd({ open, close }: { open: boolean; close: () => void }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={s.scrim}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" accessibilityRole="button" />
        <Animated.View entering={SlideInDown.springify().damping(20).stiffness(180)} style={[s.sheet, { backgroundColor: c.bg, paddingBottom: inset.bottom + 20 }]}>
          <View style={[s.grip, { backgroundColor: c.line }]} />
          {ACTIONS.map((a, i) => (
            <Animated.View key={a.label} entering={FadeInDown.delay(70 + i * 40).springify().damping(16)}>
              <Press style={[s.action, { backgroundColor: c.card, borderColor: c.line }]} onPress={() => { tap(); close(); router.push(a.href); }}>
                <IconTile icon={a.icon} bg={c.warnBg} color={c.warn} />
                <View style={{ flex: 1 }}>
                  <Txt v="strong">{a.label}</Txt>
                  <Txt v="small" tone="sub">{a.sub}</Txt>
                </View>
                <Icon name="chevron-right" color={c.sub} />
              </Press>
            </Animated.View>
          ))}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 480, height: 70, borderRadius: 26, backgroundColor: night.mid, borderWidth: 1, borderColor: night.line, overflow: 'hidden' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  plus: { width: 50, height: 50, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  light: { position: 'absolute', top: 0, bottom: 0, left: 0, alignItems: 'center' },
  lamp: { width: 26, height: 3.5, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: lamp.base },
  beam: { width: 52, flex: 1, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  scrim: { flex: 1, backgroundColor: 'rgba(5,18,21,0.6)' },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 18, paddingTop: 10, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  grip: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 8 },
  action: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 13, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
});
