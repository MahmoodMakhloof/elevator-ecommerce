"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, X } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import {
  resolveNotificationHref,
  useNotificationsStore,
} from "@/lib/store/notifications.store";
import type { AppNotification } from "@/lib/types";

const POLL_MS = 20000;
const TOAST_MS = 10000;

/**
 * The single notification poller for the portal.
 *
 * - Polls unread notifications every 20s, only while the tab is visible
 *   (resumes with an immediate poll when the tab comes back).
 * - Keeps the bell's unread count in the shared store.
 * - Pops a small toast for notifications that arrived since the last poll
 *   (never for the backlog present at page load), with an optional chime.
 *   The sound toggle lives in settings — no floating button over content.
 */
export function NotificationAlerts() {
  const router = useRouter();
  const { t, dir } = useI18n();
  const userId = useAuthStore((state) => state.user?.id);
  const setUnreadCount = useNotificationsStore((s) => s.setUnreadCount);
  const loadSoundPreference = useNotificationsStore((s) => s.loadSoundPreference);
  const markRead = useNotificationsStore((s) => s.markRead);
  const resetStore = useNotificationsStore((s) => s.reset);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const soundRef = useRef(true);

  useEffect(
    () =>
      useNotificationsStore.subscribe((state) => {
        soundRef.current = state.soundEnabled;
      }),
    [],
  );

  useEffect(() => {
    setToasts([]);
    if (!userId) {
      resetStore();
      return;
    }
    loadSoundPreference(userId);

    let stopped = false;
    let initialized = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new Set<string>();
    let audio: AudioContext | undefined;

    const unlockAudio = () => {
      try {
        if (!audio) audio = new AudioContext();
        void audio.resume().catch(() => undefined);
      } catch {
        /* audio unsupported */
      }
    };
    document.addEventListener("pointerdown", unlockAudio);

    const chime = () => {
      if (!soundRef.current || audio?.state !== "running") return;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.connect(gain);
      gain.connect(audio.destination);
      tone.frequency.value = 880;
      gain.gain.setValueAtTime(0.12, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
      tone.start();
      tone.stop(audio.currentTime + 0.4);
    };

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") {
        timer = setTimeout(poll, POLL_MS);
      }
    };

    const poll = async () => {
      try {
        const unread = await apiClient.getNotifications(true);
        if (stopped) return;
        // The list is capped at 100 server-side; ask for the exact count then.
        if (unread.length >= 100) {
          const { count } = await apiClient.getUnreadNotificationsCount();
          setUnreadCount(Number(count) || unread.length);
        } else {
          setUnreadCount(unread.length);
        }
        const fresh = unread.filter((n) => !seen.has(n.id));
        unread.forEach((n) => seen.add(n.id));
        if (initialized && fresh.length) {
          setToasts((current) => [...fresh, ...current].slice(0, 3));
          chime();
        }
        initialized = true;
      } catch {
        /* keep the session undisturbed; try again next tick */
      } finally {
        schedule();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void poll();
      } else {
        clearTimeout(timer);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("pointerdown", unlockAudio);
      document.removeEventListener("visibilitychange", onVisibility);
      if (audio) void audio.close().catch(() => undefined);
    };
  }, [userId, setUnreadCount, loadSoundPreference, resetStore]);

  // Auto-dismiss toasts.
  useEffect(() => {
    if (!toasts.length) return;
    const timer = setTimeout(() => setToasts((current) => current.slice(0, -1)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toasts]);

  if (!userId || toasts.length === 0) return null;

  const dismiss = (id: string) => setToasts((current) => current.filter((n) => n.id !== id));

  const open = async (notice: AppNotification) => {
    dismiss(notice.id);
    void markRead(notice.id).catch(() => undefined);
    const href = resolveNotificationHref(notice.link, notice.metadata);
    if (!href) return;
    if (href.startsWith("/")) router.push(href);
    else window.open(href, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      dir={dir}
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:end-4 sm:w-80"
    >
      {toasts.map((notice) => (
        <div
          key={notice.id}
          className="pointer-events-auto flex items-start gap-3 rounded-md border border-border bg-popover p-3.5 text-popover-foreground shadow-lg animate-in fade-in-0 slide-in-from-bottom-2"
        >
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Bell className="size-4" aria-hidden="true" />
          </span>
          <button
            type="button"
            onClick={() => void open(notice)}
            className="min-w-0 flex-1 text-start focus-visible:outline-none"
          >
            <p className="truncate text-sm font-semibold">{notice.title}</p>
            <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{notice.message}</p>
          </button>
          <button
            type="button"
            aria-label={t.notifications.dismiss}
            onClick={() => dismiss(notice.id)}
            className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
