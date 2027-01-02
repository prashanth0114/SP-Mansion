import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { placeName } from '@/lib/beds';
import type { Room, Tenant } from '@/lib/types';

import { Icon, Press, Txt, type IconName } from './kit';
import { KIND, KIND_ORDER } from './place';
import { alarm, lamp, night } from './theme';

export const floorName = (f: number) => (f === 0 ? 'Ground floor' : `Floor ${f}`);
export type PaneState = 'lit' | 'late' | 'dark';

/** One pane per bed: lit when someone lives there, red when their rent is late. */
function Pane({ state, delay }: { state: PaneState; delay: number }) {
  const still = useReducedMotion();
  const glow = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    glow.set(0);
    // A lamp flickers once as it comes on; late rent keeps pulsing.
    const on = withSequence(withTiming(0.7, { duration: 90 }), withTiming(0.3, { duration: 80 }), withTiming(1, { duration: 320 }));
    const pulse = withSequence(withTiming(1, { duration: 400 }), withRepeat(withTiming(0.72, { duration: 1100 }), -1, true));
    glow.set(withDelay(delay, state === 'late' ? pulse : on));
    return () => cancelAnimation(glow);
  }, [state, delay, still, glow]);
  const style = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return (
    <View style={s.pane}>
      {state !== 'dark' && (
        <Animated.View style={[StyleSheet.absoluteFill, style]}>
          <LinearGradient colors={state === 'late' ? [alarm.top, alarm.base] : [lamp.top, lamp.deep]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}
    </View>
  );
}

export function RoomWindow({ capacity, states, width = 54, index = 0 }: { capacity: number; states: PaneState[]; width?: number; index?: number }) {
  const count = Math.max(capacity, states.length, 1);
  const rows = count > 3 ? 2 : 1;
  const perRow = Math.ceil(count / rows);
  return (
    <View style={[s.frame, { width, height: width * 1.08, borderTopLeftRadius: width / 2, borderTopRightRadius: width / 2 }]}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={s.paneRow}>
          {Array.from({ length: Math.min(perRow, count - r * perRow) }, (_, p) => (
            <Pane key={p} state={states[r * perRow + p] ?? 'dark'} delay={250 + index * 55 + p * 60} />
          ))}
        </View>
      ))}
    </View>
  );
}

const STARS = [[8, 18, 2], [19, 44, 3], [31, 14, 2], [46, 30, 2], [58, 12, 3], [69, 40, 2], [81, 20, 2], [92, 36, 3]];

/** One building: its name, then each floor from the top down, and on each floor the mansion, shops, houses and others. */
export function Facade({ name, rooms, tenants, lateIds }: { name: string; rooms: Room[]; tenants: Tenant[]; lateIds: Set<string> }) {
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => b - a);
  let index = 0;
  // Small buildings get bigger windows.
  const widest = Math.max(...floors.map((f) => rooms.filter((r) => r.floor === f).length));
  const size = widest <= 3 ? 76 : widest === 4 ? 62 : 52;
  return (
    <View>
      <View style={s.sky} pointerEvents="none">
        {STARS.map(([x, y, size]) => <View key={x} style={[s.star, { left: `${x}%`, top: y, width: size, height: size }]} />)}
      </View>
      <View style={s.sign}><Txt v="h2" color={lamp.top} numberOfLines={1}>{name}</Txt></View>
      <View style={s.roof} />
      <View style={s.wall}>
        {floors.map((f) => (
          <View key={f} style={s.floor}>
            <Txt v="strong" color={night.text}>{floorName(f)}</Txt>
            {KIND_ORDER.map((kind) => {
              const here = rooms.filter((r) => r.floor === f && (r.kind ?? 'room') === kind);
              return here.length === 0 ? null : (
                <View key={kind} style={{ gap: 8 }}>
                  <Txt v="small" color={night.dim}>{KIND[kind].group}</Txt>
                  <View style={s.windows}>
                    {here.map((room) => {
                      const living = tenants.filter((t) => t.roomId === room.id);
                      const states = living.map<PaneState>((t) => (lateIds.has(t.id) ? 'late' : 'lit'));
                      const late = states.filter((x) => x === 'late').length;
                      const taken = kind === 'room' ? `${living.length} of ${room.capacity} beds taken` : living.length ? 'rented' : 'vacant';
                      return (
                        <Press key={room.id} style={[s.window, { maxWidth: size + 34 }]} onPress={() => router.push({ pathname: '/room/[id]', params: { id: room.id } })}
                          accessibilityLabel={`${placeName(room)}, ${taken}${late ? `, ${late} late on rent` : ''}`}>
                          {kind === 'room'
                            ? <RoomWindow capacity={room.capacity} states={states} width={size} index={index++} />
                            : <ShopFront state={states[0] ?? 'dark'} icon={KIND[kind].icon} width={size} index={index++} />}
                          <Txt v="small" color={night.text} numberOfLines={1}>{room.number}</Txt>
                        </Press>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Shops and houses are let whole, so they get one square pane with a sign instead of beds. */
function ShopFront({ state, icon, width, index }: { state: PaneState; icon: IconName; width: number; index: number }) {
  return (
    <View style={[s.frame, { width, height: width * 0.86 }]}>
      <Pane state={state} delay={250 + index * 55} />
      <View style={s.shopSign}><Icon name={icon} size={width * 0.42} color={state === 'dark' ? night.dim : '#1B1300'} /></View>
    </View>
  );
}

const s = StyleSheet.create({
  sky: { height: 58 },
  star: { position: 'absolute', borderRadius: 4, backgroundColor: '#CFE3E2', opacity: 0.55 },
  sign: { alignSelf: 'center', maxWidth: '86%', borderWidth: 1.5, borderColor: night.line, borderBottomWidth: 0, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: night.mid, paddingHorizontal: 22, paddingTop: 9, paddingBottom: 7 },
  roof: { height: 9, borderRadius: 4, backgroundColor: night.line },
  wall: { marginHorizontal: 9, backgroundColor: night.wall, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 18, gap: 14 },
  floor: { gap: 8 },
  windows: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 12 },
  window: { alignItems: 'center', gap: 4 },
  frame: { borderRadius: 6, overflow: 'hidden', backgroundColor: night.line, padding: 3, gap: 3 },
  shopSign: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  paneRow: { flex: 1, flexDirection: 'row', gap: 3 },
  pane: { flex: 1, backgroundColor: night.pane, overflow: 'hidden' },
});
