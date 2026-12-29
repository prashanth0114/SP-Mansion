import { Tabs } from 'expo-router/js-tabs';

import { useColors } from '@/ui/theme';
import { TabBar } from '@/ui/tab-bar';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="rooms" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="accounts" />
    </Tabs>
  );
}
