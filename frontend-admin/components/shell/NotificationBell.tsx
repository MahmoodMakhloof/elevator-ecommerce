"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavBadges } from "./use-nav-badges";

export function NotificationBell() {
  const { unread } = useNavBadges();
  return (
    <Button variant="ghost" size="icon" asChild className="relative">
      <Link
        href="/dashboard/notifications"
        aria-label={`الإشعارات${unread ? ` (${unread} غير مقروءة)` : ""}`}
      >
        <Bell />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground numeric"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}
