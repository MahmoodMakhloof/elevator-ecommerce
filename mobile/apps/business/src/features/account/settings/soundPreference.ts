/**
 * «صوت الإشعارات» on/off, like the trader portal's preference
 * (frontend-trader/lib/store/notifications.store.ts): device-only, per user
 * (the portal keeps it in localStorage per user id; no server setting exists).
 * In the app it controls the sound of a push that arrives while the app is
 * open (core `setInAppNotificationSound`); with the app closed the system
 * notification settings decide.
 */

import { useEffect } from 'react';
import { create } from 'zustand';
import { getItem, restoreThemePreference, setInAppNotificationSound, setItem, useSession } from '@montra/core';

const keyFor = (userId: string) => `montra.notifications.sound.${userId}`;

interface SoundPreferenceState {
  userId: string | null;
  enabled: boolean;
  load: (userId: string | null) => void;
  setEnabled: (enabled: boolean) => void;
}

export const useSoundPreference = create<SoundPreferenceState>()((set, get) => ({
  userId: null,
  enabled: true,
  load: (userId) => {
    if (get().userId === userId) return;
    set({ userId, enabled: true });
    setInAppNotificationSound(true);
    if (!userId) return;
    void getItem(keyFor(userId)).then((raw) => {
      if (get().userId !== userId) return; // switched account meanwhile
      const enabled = raw !== 'off';
      set({ enabled });
      setInAppNotificationSound(enabled);
    });
  },
  setEnabled: (enabled) => {
    const userId = get().userId;
    set({ enabled });
    setInAppNotificationSound(enabled);
    if (userId) void setItem(keyFor(userId), enabled ? null : 'off');
  },
}));

/**
 * Applies this device's preferences: the appearance override at once, the
 * notification sound for whoever is signed in. Called by the root layout.
 */
export function useDevicePreferences(): void {
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.user?.id ?? null) : null));
  const load = useSoundPreference((s) => s.load);
  useEffect(() => {
    void restoreThemePreference();
  }, []);
  useEffect(() => {
    load(userId);
  }, [userId, load]);
}
