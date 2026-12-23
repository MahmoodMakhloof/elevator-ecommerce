/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Root providers: safe area, i18n (keeps the splash up until the saved
 * language is applied), session hydration, push registration + routing, toasts.
 */

import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  AppErrorBoundary,
  captureAppAttribution,
  configureApi,
  loadMontraFonts,
  useFontsReady,
  useHeaderTitleStyle,
  I18nProvider,
  configureUsage,
  installMobileMonitoring,
  OfflineBanner,
  ToastHost,
  useNotificationRouting,
  usePushRegistration,
  useSession,
  useTheme,
  useUsageTracking,
} from '@montra/core';
import { catalogs } from '../i18n';
import { resolveNotification } from '../src/lib/notificationRoutes';
import { useTrackCurrentPath } from '../src/lib/auth';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureApi({ clientName: 'customer-app' });
// Tajawal (bundled TTFs, same font as the website): registered before the first screen.
void loadMontraFonts();
// Crash/error reporting; a no-op unless EXPO_PUBLIC_SENTRY_DSN is set (docs/MONITORING.md).
installMobileMonitoring({ app: 'customer' });
// Usage tracking (docs/ANALYTICS.md); EXPO_PUBLIC_USAGE_TRACKING=0 turns it off.
configureUsage({ surface: 'CUSTOMER_APP' });

export default function RootLayout() {
  // Start reading the stored session while the language loads.
  useEffect(() => {
    void useSession.getState().hydrate();
  }, []);

  return (
    <SafeAreaProvider>
      <I18nProvider catalogs={catalogs}>
        <AppErrorBoundary>
          <AppShell />
        </AppErrorBoundary>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

function AppShell() {
  const theme = useTheme();
  const headerTitleStyle = useHeaderTitleStyle();
  const status = useSession((s) => s.status);
  // Fonts are local and settle in ms (2.5 s cap): waiting avoids a system-font flash.
  const fontsReady = useFontsReady();

  useEffect(() => {
    if (status !== 'loading' && fontsReady) SplashScreen.hideAsync().catch(() => undefined);
  }, [status, fontsReady]);

  // Campaign deep links (utm_*, qr, ref, fbclid): remember the first one for the request / sign-up.
  useEffect(() => {
    void Linking.getInitialURL().then((url) => captureAppAttribution(url)).catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => void captureAppAttribution(e.url));
    return () => sub.remove();
  }, []);

  useNotificationRouting(resolveNotification);
  usePushRegistration();
  useUsageTracking();
  useTrackCurrentPath();

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // Until a screen names itself (loading, guest) the header is empty, never the route's file name.
          title: '',
          headerStyle: { backgroundColor: theme.colors.card },
          headerTintColor: theme.colors.text,
          headerTitleStyle,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false, presentation: 'modal' }} />
      </Stack>
      <OfflineBanner />
      <ToastHost />
    </>
  );
}
