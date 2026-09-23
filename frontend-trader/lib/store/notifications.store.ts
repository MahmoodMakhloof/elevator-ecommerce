"use client";

import { create } from "zustand";

import { apiClient } from "@/lib/api/client";
import type { AppNotification } from "@/lib/types";

/**
 * Shared notification state for the bell, the inbox page and the toast
 * poller (components/NotificationAlerts.tsx). One poller feeds it; everything
 * else just reads.
 */
interface NotificationsState {
  unreadCount: number;
  /** Latest notifications (all, newest first) for the bell dropdown / inbox. */
  items: AppNotification[];
  itemsLoaded: boolean;
  soundEnabled: boolean;

  setUnreadCount: (count: number) => void;
  /** Loads the list; throws so callers can show <ErrorState>. */
  loadItems: (unreadOnly?: boolean) => Promise<AppNotification[]>;
  refreshCount: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  loadSoundPreference: (userId: string) => void;
  setSoundEnabled: (userId: string, enabled: boolean) => void;
  reset: () => void;
}

const soundKey = (userId: string) => `notification-sound-${userId}`;

export const useNotificationsStore = create<NotificationsState>()((set, get) => ({
  unreadCount: 0,
  items: [],
  itemsLoaded: false,
  soundEnabled: true,

  setUnreadCount: (count) => set({ unreadCount: Math.max(0, count) }),

  loadItems: async (unreadOnly = false) => {
    const items = await apiClient.getNotifications(unreadOnly);
    if (!unreadOnly) {
      set({ items, itemsLoaded: true, unreadCount: items.filter((n) => !n.read).length });
    }
    return items;
  },

  refreshCount: async () => {
    const { count } = await apiClient.getUnreadNotificationsCount();
    set({ unreadCount: Number(count) || 0 });
  },

  markRead: async (id) => {
    const target = get().items.find((n) => n.id === id);
    await apiClient.markNotificationAsRead(id);
    set((state) => ({
      items: state.items.map((n) => (n.id === id ? { ...n, read: true } : n)),
      unreadCount: target && !target.read ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
    }));
  },

  markAllRead: async () => {
    await apiClient.markAllNotificationsAsRead();
    set((state) => ({
      items: state.items.map((n) => ({ ...n, read: true })),
      unreadCount: 0,
    }));
  },

  loadSoundPreference: (userId) => {
    try {
      set({ soundEnabled: localStorage.getItem(soundKey(userId)) !== "off" });
    } catch {
      /* storage unavailable */
    }
  },

  setSoundEnabled: (userId, enabled) => {
    try {
      localStorage.setItem(soundKey(userId), enabled ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
    set({ soundEnabled: enabled });
  },

  reset: () => set({ unreadCount: 0, items: [], itemsLoaded: false }),
}));

/** Where a notification's `link` should take the user, or null. */
export function resolveNotificationHref(link?: string | null): string | null {
  if (!link) return null;
  if (link.startsWith("/")) return link;
  if (/^https?:\/\//i.test(link)) return link;
  return null;
}
