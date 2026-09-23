"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, CheckCheck, Volume2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { interpolate, useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { useNotificationsStore } from "@/lib/store/notifications.store";
import { cn, formatNumber } from "@/lib/utils";
import { NotificationItem } from "./NotificationItem";
import { NOTIFICATIONS_HREF } from "./nav-config";

/**
 * Top-bar bell: unread badge (fed by the NotificationAlerts poller) and a
 * dropdown with the latest notifications, mark-all-read and the sound toggle.
 */
export function NotificationBell() {
  const { t, locale } = useI18n();
  const userId = useAuthStore((s) => s.user?.id);
  const { unreadCount, items, itemsLoaded, soundEnabled, loadItems, markAllRead, setSoundEnabled } =
    useNotificationsStore();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    loadItems().catch(() => setFailed(true));
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, loadItems]);

  const latest = items.slice(0, 8);
  const badge = unreadCount > 99 ? "99+" : formatNumber(unreadCount, locale);

  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => {
          setFailed(false);
          setOpen((v) => !v);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          unreadCount
            ? `${t.notifications.bellLabel} — ${interpolate(t.notifications.unreadCount, { count: unreadCount })}`
            : t.notifications.bellLabel
        }
        className="relative text-muted-foreground hover:text-foreground"
      >
        <Bell aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="numeric absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground ring-2 ring-card">
            {badge}
          </span>
        ) : null}
      </Button>

      {open ? (
        <div
          role="dialog"
          aria-label={t.notifications.title}
          className="fixed inset-x-4 top-16 z-50 flex max-h-[min(32rem,calc(100dvh-5rem))] flex-col overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg animate-in fade-in-0 slide-in-from-top-2 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold">{t.notifications.title}</span>
              {unreadCount > 0 ? (
                <span className="text-xs text-muted-foreground">
                  {interpolate(t.notifications.unreadCount, { count: formatNumber(unreadCount, locale) })}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {userId ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setSoundEnabled(userId, !soundEnabled)}
                  aria-pressed={soundEnabled}
                  aria-label={t.notifications.toggleSound}
                  title={soundEnabled ? t.notifications.soundOn : t.notifications.soundOff}
                  className="text-muted-foreground"
                >
                  {soundEnabled ? <Volume2 aria-hidden="true" /> : <BellOff aria-hidden="true" />}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                disabled={unreadCount === 0}
                onClick={() => void markAllRead().catch(() => undefined)}
                className="text-xs"
              >
                <CheckCheck aria-hidden="true" />
                {t.notifications.markAllRead}
              </Button>
            </div>
          </div>

          <div className="flex-1 divide-y divide-border overflow-y-auto">
            {!itemsLoaded && !failed ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex flex-col gap-2 px-4 py-3">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              ))
            ) : failed && !itemsLoaded ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t.errors.loadTitle}</p>
            ) : latest.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <Bell className="size-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm font-medium">{t.notifications.empty}</p>
                <p className="text-xs text-muted-foreground">{t.notifications.emptyDescription}</p>
              </div>
            ) : (
              latest.map((n) => (
                <NotificationItem key={n.id} notification={n} compact onNavigate={() => setOpen(false)} />
              ))
            )}
          </div>

          <Link
            href={NOTIFICATIONS_HREF}
            onClick={() => setOpen(false)}
            className={cn(
              "border-t border-border px-4 py-3 text-center text-sm font-medium text-primary hover:bg-surface focus-visible:outline-none focus-visible:bg-surface"
            )}
          >
            {t.notifications.viewAll}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
