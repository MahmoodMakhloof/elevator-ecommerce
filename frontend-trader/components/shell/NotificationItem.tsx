"use client";

import { useRouter } from "next/navigation";

import { DateText } from "@/components/portal";
import { resolveNotificationHref, useNotificationsStore } from "@/lib/store/notifications.store";
import type { AppNotification } from "@/lib/types";
import { cn, keepCodes } from "@/lib/utils";

/**
 * One notification row (bell dropdown + inbox page). Clicking marks it read
 * and follows its `link`.
 */
export function NotificationItem({
  notification,
  onNavigate,
  compact = false,
}: {
  notification: AppNotification;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const markRead = useNotificationsStore((s) => s.markRead);
  const href = resolveNotificationHref(notification.link, notification.metadata);

  const handleClick = () => {
    if (!notification.read) void markRead(notification.id).catch(() => undefined);
    onNavigate?.();
    if (!href) return;
    if (href.startsWith("/")) router.push(href);
    else window.open(href, "_blank", "noopener,noreferrer");
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "flex w-full items-start gap-3 text-start transition-colors hover:bg-surface focus-visible:bg-surface focus-visible:outline-none",
        compact ? "px-4 py-3" : "px-4 py-4 sm:px-5",
        !notification.read && "bg-accent/40"
      )}
    >
      <span
        className={cn(
          "mt-1.5 size-2 shrink-0 rounded-full",
          notification.read ? "bg-transparent" : "bg-primary"
        )}
        aria-hidden="true"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("text-sm text-foreground", notification.read ? "font-medium" : "font-semibold")}>
          {notification.title}
        </span>
        {/* Some events send the same sentence as title and body: show it once. */}
        {notification.message?.trim() && notification.message.trim() !== notification.title?.trim() ? (
          <span className={cn("text-sm text-muted-foreground", compact && "line-clamp-2")}>
            {keepCodes(notification.message)}
          </span>
        ) : null}
        <DateText value={notification.createdAt} relative className="mt-0.5 text-xs text-muted-foreground" />
      </span>
    </button>
  );
}
