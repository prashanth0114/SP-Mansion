import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/lib/store';

import { Empty, Txt } from './kit';
import { TAB_SPACE } from './tab-bar';
import { lamp, useColors } from './theme';

/** Shared by the tabs: scrolling body, loading and error states, room for the floating bar. */
export function TabPage({ title, right, top, children }: { title?: string; right?: ReactNode; top?: ReactNode; children: ReactNode }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { ready, error } = useStore();
  return (
    <ScrollView style={{ backgroundColor: c.bg }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: TAB_SPACE + inset.bottom, flexGrow: 1 }}>
      {top}
      <View style={[s.body, !top && { paddingTop: inset.top + 18 }]}>
        {title ? <View style={s.head}><Txt v="h1" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>{right}</View> : null}
        {error ? <Empty icon="cloud-alert" title="Could not load your data" text={error} />
          : ready ? children
          : <ActivityIndicator size="large" color={lamp.base} style={{ marginTop: 80 }} accessibilityLabel="Loading" />}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 18, width: '100%', maxWidth: 680, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16, minHeight: 44 },
});
