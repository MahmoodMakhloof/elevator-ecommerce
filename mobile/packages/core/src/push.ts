/**
 * Expo push notifications: permission, token registration with the API, and
 * mapping a tapped notification to a screen.
 *
 * The backend sends `data: { screen, id, ... }` (see backend/src/open-market
 * push.service.ts / scheduler and verification.service.ts). Each app decides
 * which route a screen name opens by passing a resolver to
 * useNotificationRouting — core stays route-agnostic.
 */

import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { registerDevice, unregisterDevice } from './api/devices';
import { markRead } from './api/notifications';
import { useUnreadNotifications } from './hooks/useUnreadNotifications';
import { onBeforeSignOut, useSession } from './auth/session';
import { getItem, setItem, StorageKeys } from './storage';

/**
 * Screen names the backend puts in `data.screen`
 * (backend/src/notifications/notification-push-route.ts + open-market/verification pushes).
 */
export type PushScreen =
  // customer app
  | 'request'
  | 'market-chat'
  | 'rate-offer'
  | 'verification'
  | 'store-order'
  | 'store-return'
  | 'wallet'
  | 'project'
  | 'quote-request'
  | 'service-request'
  | 'cabin-order'
  | 'cabin-designs'
  | 'maintenance'
  // business app
  | 'trader-request'
  | 'trader-order'
  | 'trader-return'
  | 'trader-project-order'
  | 'market-plan'
  | 'market-featured'
  | 'market-report'
  | 'cabin-offer'
  | 'support-ticket';

export interface PushData {
  screen?: PushScreen | string;
  id?: string;
  /** Present on 'rate-offer' (the offer's request). */
  requestId?: string;
  /** The in-app notification this push mirrors: marked read when the push is tapped. */
  notificationId?: string;
  [key: string]: unknown;
}

/** Returns the route to open for a notification, or null to ignore it. */
export type NotificationResolver = (data: PushData) => Href | null | undefined;

// Show notifications while the app is open too: an offer arriving while the
// technician is on another screen is exactly what they wait for.
//
// The sound is the user's choice (business app Settings › Preferences, like the
// trader portal's «صوت الإشعارات»): it applies while the app is open; when the
// app is closed the OS notification settings decide.
let inAppNotificationSound = true;

/** Play (or not) the sound of a notification that arrives while the app is open. */
export function setInAppNotificationSound(enabled: boolean): void {
  inAppNotificationSound = enabled;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: inAppNotificationSound,
    shouldSetBadge: false,
  }),
});

function projectId(): string | undefined {
  const fromExtra = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  const id = fromExtra ?? Constants.easConfig?.projectId;
  // The placeholder in app.config.ts is not a real project.
  return id && !id.startsWith('REPLACE_') ? id : undefined;
}

export type PushRegistrationResult =
  | { status: 'registered'; token: string }
  | { status: 'denied' }
  | { status: 'unavailable'; reason: 'simulator' | 'no-project-id' | 'error' };

/**
 * Asks for permission (once; the OS remembers a refusal), gets the Expo push
 * token and registers it with the API. Call after sign-in and on app start
 * when signed in; it is cheap when already registered.
 */
export async function registerForPushNotifications(): Promise<PushRegistrationResult> {
  if (!Device.isDevice) return { status: 'unavailable', reason: 'simulator' };

  if (Platform.OS === 'android') {
    // Android 13+ shows the permission prompt only once a channel exists.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Montra',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return { status: 'denied' };

  const id = projectId();
  if (!id) return { status: 'unavailable', reason: 'no-project-id' };

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    await registerDevice(token, Platform.OS === 'ios' ? 'ios' : 'android');
    await setItem(StorageKeys.pushToken, token);
    return { status: 'registered', token };
  } catch {
    return { status: 'unavailable', reason: 'error' };
  }
}

/** Stops pushes to this device for the signed-in user. Runs automatically on sign-out. */
export async function unregisterPush(): Promise<void> {
  const token = await getItem(StorageKeys.pushToken);
  if (!token) return;
  try {
    await unregisterDevice(token);
  } finally {
    await setItem(StorageKeys.pushToken, null);
  }
}

onBeforeSignOut(() => unregisterPush());

function dataOf(response: Notifications.NotificationResponse): PushData {
  return (response.notification.request.content.data ?? {}) as PushData;
}

/**
 * Opens the screen for tapped notifications — both while running and the one
 * that cold-started the app. Waits for the session so protected screens are
 * not opened before the token is loaded. Mount once in the root layout.
 */
export function useNotificationRouting(resolve: NotificationResolver): void {
  const status = useSession((s) => s.status);
  const lastResponse = Notifications.useLastNotificationResponse();
  const handled = useRef(new Set<string>());
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;

  const open = (response: Notifications.NotificationResponse) => {
    const key = response.notification.request.identifier;
    if (handled.current.has(key)) return;
    handled.current.add(key);
    const data = dataOf(response);
    // The tap is the read: keep the inbox and the unread badge in step.
    if (typeof data.notificationId === 'string' && useSession.getState().status === 'signedIn') {
      markRead(data.notificationId)
        .then((r) => useUnreadNotifications.getState().decrement(r.count))
        .catch(() => undefined);
    }
    const href = resolveRef.current(data);
    if (href) router.push(href);
  };

  useEffect(() => {
    if (status === 'loading' || !lastResponse) return;
    if (lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    open(lastResponse);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, lastResponse]);

  useEffect(() => {
    if (status === 'loading') return;
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
}

/**
 * Registers the device whenever a user is signed in (startup and right after
 * sign-in). Mount once in the root layout.
 */
export function usePushRegistration(enabled = true): void {
  const userId = useSession((s) => (s.status === 'signedIn' ? s.user?.id ?? null : null));
  useEffect(() => {
    if (!enabled || !userId) return;
    registerForPushNotifications().catch(() => undefined);
  }, [enabled, userId]);
}
