/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Root providers: safe area, i18n, session hydration, push registration +
 * routing, toasts. Mode selection happens in app/index.tsx.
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
  useFontsReady,
  useHeaderTitleStyle,
  I18nProvider,
  configureUsage,
  installMobileMonitoring,
  OfflineBanner,
  restoreThemePreference,
  ToastHost,
  useNotificationRouting,
  usePushRegistration,
  useSession,
  useTheme,
  useUnreadNotificationsSync,
  useUsageTracking,
} from '@montra/core';
import { catalogs } from '../i18n';
import { resolveNotification } from '../src/lib/notificationRoutes';
import { useMemberRouteGuard } from '../src/lib/memberRouteGuard';
import { useDevicePreferences } from '../src/features/account/settings/soundPreference';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureApi({ clientName: 'business-app' });
// Tajawal (bundled TTFs, same font as the website): registered before the first screen.
void loadMontraFonts();
// Crash/error reporting; a no-op unless EXPO_PUBLIC_SENTRY_DSN is set (docs/MONITORING.md).
installMobileMonitoring({ app: 'business' });
// Usage tracking (docs/ANALYTICS.md); EXPO_PUBLIC_USAGE_TRACKING=0 turns it off.
configureUsage({ surface: 'BUSINESS_APP' });
// Appearance chosen in Settings (light / dark / system), applied before the first frame where possible.
void restoreThemePreference();

export default function RootLayout() {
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

  useNotificationRouting(resolveNotification);
  usePushRegistration();
  useUsageTracking();
  // Unread count for the inbox header bell and the «حسابي» row (both modes).
  useUnreadNotificationsSync();
  // Team members never land on a screen their role may not use.
  useMemberRouteGuard();
  // Settings › Preferences: appearance override + in-app notification sound for this user.
  useDevicePreferences();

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
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="(trader)" options={{ headerShown: false }} />
        <Stack.Screen name="(factory)" options={{ headerShown: false }} />
        <Stack.Screen name="unsupported" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="choose-business" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="role-blocked" options={{ headerShown: false }} />
      </Stack>
      <OfflineBanner />
      <ToastHost />
    </>
  );
}
