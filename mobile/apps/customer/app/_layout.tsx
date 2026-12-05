/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Root providers: safe area, i18n (keeps the splash up until the saved
 * language is applied), session hydration, push registration + routing, toasts.
 */

import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  AppErrorBoundary,
  configureApi,
  loadMontraFonts,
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
// DESIGN v2: IBM Plex Sans Arabic (remote TTFs for now; silent system-font fallback).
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

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);

  useNotificationRouting(resolveNotification);
  usePushRegistration();
  useUsageTracking();
  useTrackCurrentPath();

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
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
