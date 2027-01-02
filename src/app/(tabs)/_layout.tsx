import { Tabs } from 'expo-router/js-tabs';

import { useOffice } from '@/lib/auth';
import { useColors } from '@/ui/theme';
import { TabBar } from '@/ui/tab-bar';

export default function TabsLayout() {
  const c = useColors();
  const office = useOffice();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="rooms" />
      <Tabs.Screen name="people" />
      <Tabs.Protected guard={office}>
        <Tabs.Screen name="accounts" />
      </Tabs.Protected>
    </Tabs>
  );
}
