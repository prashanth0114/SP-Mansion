import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { signIn, signOut, useAuth } from '@/lib/auth';
import { useSave } from '@/ui/form';
import { Press, Txt } from '@/ui/kit';
import { lamp, night } from '@/ui/theme';

function LitWindow() {
  const still = useReducedMotion();
  const on = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    on.set(withDelay(350, withSequence(
      withTiming(0.8, { duration: 80 }), withTiming(0.15, { duration: 90 }), withTiming(1, { duration: 500 }),
      withRepeat(withTiming(0.86, { duration: 2400 }), -1, true),
    )));
  }, [still, on]);
  const lit = useAnimatedStyle(() => ({ opacity: on.get() }));
  const halo = useAnimatedStyle(() => ({ opacity: on.get(), transform: [{ scale: 0.85 + on.get() * 0.15 }] }));
  return (
    <View style={s.window}>
      <Animated.View style={[s.halo, halo]}>
        <Svg width={420} height={420}>
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={lamp.base} stopOpacity={0.55} />
              <Stop offset="0.5" stopColor={lamp.base} stopOpacity={0.16} />
              <Stop offset="1" stopColor={lamp.base} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={210} cy={210} r={210} fill="url(#halo)" />
        </Svg>
      </Animated.View>
      <View style={s.frame}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={s.pane}>
            <Animated.View style={[StyleSheet.absoluteFill, lit]}><LinearGradient colors={[lamp.top, lamp.deep]} style={StyleSheet.absoluteFill} /></Animated.View>
          </View>
        ))}
      </View>
      <View style={s.sill} />
    </View>
  );
}

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

export default function Login() {
  const auth = useAuth();
  const inset = useSafeAreaInsets();
  const { busy, run } = useSave();
  return (
    <LinearGradient colors={[night.sky, night.low]} style={[s.page, { paddingTop: inset.top + 24, paddingBottom: inset.bottom + 28 }]}>
      <StatusBar style="light" />
      <View style={s.art}><LitWindow /></View>
      <Animated.View entering={FadeInDown.delay(250).springify().damping(17)} style={s.copy}>
        <Txt v="hero" color={night.text}>Illam</Txt>
        <Txt color={night.dim}>Rooms, people, rent and electricity for your mansion, in one place.</Txt>
      </Animated.View>
      <View style={s.action}>
        {auth.status === 'loading' ? <ActivityIndicator color={lamp.base} accessibilityLabel="Signing in" /> : null}
        {auth.status === 'signedOut' ? (
          <Animated.View entering={FadeInDown.delay(420).springify().damping(17)}>
            <GoogleButton label={busy ? 'Signing in…' : 'Continue with Google'} busy={busy} onPress={() => run(signIn)} />
          </Animated.View>
        ) : null}
        {auth.status === 'noAccess' ? (
          <Animated.View entering={FadeIn} style={{ gap: 14 }}>
            <Txt v="h2" color={night.text}>No access yet</Txt>
            <Txt color={night.dim}>{auth.email} is not on the staff list. Ask the owner to add it under Settings, then this screen opens by itself.</Txt>
            <GoogleButton label="Use another account" busy={busy} onPress={() => run(signOut)} />
          </Animated.View>
        ) : null}
        {auth.status === 'unconfigured' ? (
          <View style={{ gap: 6 }}>
            <Txt v="h2" color={night.text}>Connect Firebase</Txt>
            <Txt color={night.dim}>Copy .env.example to .env, fill in your Firebase values and restart. SETUP.md has the steps.</Txt>
          </View>
        ) : null}
      </View>
    </LinearGradient>
  );
}

function GoogleButton({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} disabled={busy} accessibilityLabel={label} style={[s.google, busy && { opacity: 0.6 }]}>
      <GoogleMark />
      <Txt v="strong" color="#1F2A2C">{label}</Txt>
    </Press>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 28 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  window: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute' },
  frame: { width: 128, height: 140, borderTopLeftRadius: 64, borderTopRightRadius: 64, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pane: { width: 60, height: 66, backgroundColor: night.pane },
  sill: { width: 158, height: 12, borderRadius: 6, backgroundColor: lamp.base, marginTop: 9 },
  copy: { gap: 6, marginBottom: 28, width: '100%', maxWidth: 440, alignSelf: 'center' },
  action: { minHeight: 110, justifyContent: 'center', width: '100%', maxWidth: 440, alignSelf: 'center' },
  google: { minHeight: 56, borderRadius: 18, backgroundColor: '#FFFFFF', flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' },
});
