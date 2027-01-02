import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { HankenGrotesk_400Regular } from '@expo-google-fonts/hanken-grotesk/400Regular';
import { HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk/500Medium';
import { HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth, useOffice } from '@/lib/auth';
import { StoreProvider } from '@/lib/store';
import { useColors } from '@/ui/theme';
import { ToastProvider } from '@/ui/toast';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, failed] = useFonts({
    BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold,
    HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold,
  });
  const ready = loaded || Boolean(failed);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StoreProvider>
          <ToastProvider>
            <Screens />
          </ToastProvider>
        </StoreProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Screens() {
  const c = useColors();
  const inside = useAuth().status === 'ready';
  const office = useOffice();
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={inside}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="room/[id]" />
          <Stack.Screen name="tenant/[id]" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
        <Stack.Protected guard={inside && office}>
          <Stack.Screen name="room/form" />
          <Stack.Screen name="tenant/form" />
          <Stack.Screen name="message" />
          <Stack.Screen name="collect" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="reading" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="expense" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="vacate" options={{ animation: 'slide_from_bottom' }} />
        </Stack.Protected>
        <Stack.Protected guard={!inside}>
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
