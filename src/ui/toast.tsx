import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Txt } from './kit';
import { alarm, lamp, night } from './theme';

type Show = (text: string, tone?: 'good' | 'bad') => void;
const Context = createContext<Show>(() => {});
export const useToast = () => use(Context);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<{ id: number; text: string; bad: boolean } | null>(null);
  const inset = useSafeAreaInsets();
  const show = useCallback<Show>((text, tone = 'good') => setItem({ id: Date.now(), text, bad: tone === 'bad' }), []);
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => setItem(null), item.bad ? 5000 : 2600);
    return () => clearTimeout(t);
  }, [item]);
  return (
    <Context value={show}>
      {children}
      <View pointerEvents="none" style={[s.layer, { top: inset.top + 10 }]}>
        {item ? (
          <Animated.View key={item.id} entering={FadeInUp.springify().damping(16)} exiting={FadeOutUp} style={s.toast} accessibilityLiveRegion="assertive">
            <Icon name={item.bad ? 'alert-circle' : 'check-circle'} size={20} color={item.bad ? alarm.top : lamp.base} />
            <Txt v="strong" color={night.text} style={{ flexShrink: 1 }}>{item.text}</Txt>
          </Animated.View>
        ) : null}
      </View>
    </Context>
  );
}

const s = StyleSheet.create({
  layer: { position: 'absolute', left: 18, right: 18, alignItems: 'center' },
  toast: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: night.mid, borderWidth: 1, borderColor: night.line, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, maxWidth: 460 },
});
