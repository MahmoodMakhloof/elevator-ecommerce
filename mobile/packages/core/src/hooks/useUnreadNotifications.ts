/**
 * Unread in-app notification count, shared by every screen that shows it (tab
 * badge, account/more rows, inbox) so marking something read updates them all.
 *
 * Mount `useUnreadNotificationsSync()` once (tabs layout). It refreshes when a
 * user signs in, when the app returns to the foreground and when a push
 * arrives while the app is open — no polling, so it costs one small request
 * per event on weak networks.
 */

import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { unreadCount } from '../api/notifications';
import { getSession, useSession } from '../auth/session';

/** Foreground/focus refreshes closer together than this are skipped. */
const MIN_INTERVAL_MS = 10_000;

export interface UnreadNotificationsState {
  count: number;
  /** Fetches the count (skipped when signed out, or when fresh unless `force`). */
  refresh: (force?: boolean) => Promise<void>;
  setCount: (count: number) => void;
  /** After markRead: its `{ count }` is the number of rows it changed (0 or 1), not the unread total. */
  decrement: (by?: number) => void;
}

let lastFetch = 0;
let inFlight: Promise<void> | null = null;

export const useUnreadNotifications = create<UnreadNotificationsState>()((set) => ({
  count: 0,
  refresh: async (force = false) => {
    if (getSession().status !== 'signedIn') {
      set({ count: 0 });
      return;
    }
    if (inFlight) return inFlight;
    if (!force && Date.now() - lastFetch < MIN_INTERVAL_MS) return;
    lastFetch = Date.now();
    inFlight = unreadCount()
      .then((r) => set({ count: Math.max(0, Number(r?.count) || 0) }))
      .catch(() => undefined)
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  },
  setCount: (count) => set({ count: Math.max(0, Number(count) || 0) }),
  decrement: (by = 1) => set((s) => ({ count: Math.max(0, s.count - (Number(by) || 0)) })),
}));

/** "99+" style label for badges, or undefined when there is nothing unread. */
export function unreadBadgeLabel(count: number): string | undefined {
  if (count <= 0) return undefined;
  return count > 99 ? '99+' : String(count);
}

export function useUnreadNotificationsSync(): void {
  const userId = useSession((s) => (s.status === 'signedIn' ? s.user?.id ?? null : null));

  useEffect(() => {
    if (!userId) {
      useUnreadNotifications.getState().setCount(0);
      return;
    }
    const { refresh } = useUnreadNotifications.getState();
    void refresh(true);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    // A push received in the foreground means a new inbox row exists.
    const received = Notifications.addNotificationReceivedListener(() => void refresh(true));
    return () => {
      appState.remove();
      received.remove();
    };
  }, [userId]);
}
