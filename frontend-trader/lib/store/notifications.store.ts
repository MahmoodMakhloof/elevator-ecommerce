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

const metaStr = (v: unknown) => (typeof v === "string" && v.trim() ? encodeURIComponent(v.trim()) : undefined);

/**
 * Where a notification should take the user, or null. Tender and used-market
 * notices carry storefront paths (/provider/tenders/…, /used/…) in `link`; the
 * portal routes them by metadata (mirror of the business app's push routes,
 * backend/src/notifications/notification-push-route.ts) to its own pages.
 */
export function resolveNotificationHref(link?: string | null, metadata?: Record<string, unknown> | null): string | null {
  const m = metadata && typeof metadata === "object" ? metadata : {};
  // «هل تمت الصفقة؟» (open-market.scheduler traderDealAsk): the request page opens the deal question.
  const dealRequestId = m.action === "trader-deal" ? metaStr(m.partRequestId) : undefined;
  if (dealRequestId) return `/dashboard/market/${dealRequestId}?deal=1`;
  if (metaStr(m.usedRevealId)) return "/dashboard/used/contacts";
  const usedWantedId = metaStr(m.usedWantedId);
  if (usedWantedId) return `/dashboard/used/wanted/${usedWantedId}`;
  const usedListingId = metaStr(m.usedListingId);
  if (usedListingId) return `/dashboard/used/${usedListingId}`;
  const tenderId = metaStr(m.tenderId);
  if (tenderId) return `/dashboard/tenders/${tenderId}`;
  if (!link) return null;
  // Storefront paths a trader may still receive: map to the portal twin.
  const path = link.split(/[?#]/)[0];
  const tender = /^\/provider\/tenders\/([^/]+)$/.exec(path);
  if (tender) return `/dashboard/tenders/${tender[1]}`;
  if (path === "/used" || path.startsWith("/used/")) return `/dashboard${path}`;
  if (link.startsWith("/")) return link;
  if (/^https?:\/\//i.test(link)) return link;
  return null;
}
