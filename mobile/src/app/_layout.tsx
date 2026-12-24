import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../lib/auth';
import { useAppUpdates } from '../lib/updates';
import { C, F } from '../lib/theme';

// The start picture stays until the heading font is ready, so headings don't jump.
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useAppUpdates();
  const [fontsReady, fontsFailed] = useFonts({ Outfit_600SemiBold, Outfit_700Bold });
  const show = fontsReady || Boolean(fontsFailed); // a missing font never blocks the app
  useEffect(() => { if (show) void SplashScreen.hideAsync().catch(() => {}); }, [show]);
  if (!show) return null;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.surface },
            headerTintColor: C.ink,
            headerTitleStyle: { fontFamily: F.semi, fontSize: 19 },
            contentStyle: { backgroundColor: C.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="paper/[slug]" options={{ title: 'Paper' }} />
          <Stack.Screen name="test" options={{ title: 'Test', gestureEnabled: false }} />
          <Stack.Screen name="login" options={{ title: 'Log in', presentation: 'modal' }} />
          <Stack.Screen name="history" options={{ title: 'My tests' }} />
          <Stack.Screen name="vacancies" options={{ title: 'Vacancies' }} />
          <Stack.Screen name="vacancy/[slug]" options={{ title: 'Vacancy' }} />
          <Stack.Screen name="pay-calculator" options={{ title: 'Pay calculator' }} />
          <Stack.Screen name="about" options={{ title: 'About RuleDesk' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Delete my account' }} />
          <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
