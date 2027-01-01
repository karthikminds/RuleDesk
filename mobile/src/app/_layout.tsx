import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { useFonts } from 'expo-font';
import { Stack, usePathname, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SearchButton } from '../components/SearchButton';
import { Button, Empty } from '../components/ui';
import { AuthProvider } from '../lib/auth';
import { reportError, setCrashScreen, startCrashReports } from '../lib/crash';
import { useVersionCheck } from '../lib/newVersion';
import { useAppUpdates } from '../lib/updates';
import { C, F } from '../lib/theme';

// The start picture stays until the heading font is ready, so headings don't jump.
void SplashScreen.preventAutoHideAsync().catch(() => {});

startCrashReports();

/** Shown instead of a blank screen when a screen breaks. The fault is reported, without personal details. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { reportError(error, true); void SplashScreen.hideAsync().catch(() => {}); }, [error]);
  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <Empty icon="alert-circle-outline" title="Something went wrong on this screen"
        body="A short report goes to RuleDesk so this can be fixed. It has no personal details."
        action={<Button title="Try again" onPress={() => void retry()} />} />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const path = usePathname();
  useEffect(() => { setCrashScreen(path); }, [path]);
  useAppUpdates();
  useVersionCheck();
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
            headerRight: () => <SearchButton />,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="paper/[slug]" options={{ title: 'Paper' }} />
          <Stack.Screen name="test" options={{ title: 'Test', gestureEnabled: false, headerRight: undefined }} />
          <Stack.Screen name="login" options={{ title: 'Log in', presentation: 'modal', headerRight: undefined }} />
          <Stack.Screen name="history" options={{ title: 'My tests' }} />
          <Stack.Screen name="review" options={{ title: 'Your answers' }} />
          <Stack.Screen name="mistakes" options={{ title: 'Mistakes' }} />
          <Stack.Screen name="daily-quiz" options={{ title: 'Daily quiz' }} />
          <Stack.Screen name="search" options={{ title: 'Search', headerRight: undefined }} />
          <Stack.Screen name="vacancies" options={{ title: 'Vacancies' }} />
          <Stack.Screen name="vacancy/[slug]" options={{ title: 'Vacancy' }} />
          <Stack.Screen name="pay-calculator" options={{ title: 'Pay calculator' }} />
          <Stack.Screen name="about" options={{ title: 'About RuleDesk' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Delete my account', headerRight: undefined }} />
          <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
