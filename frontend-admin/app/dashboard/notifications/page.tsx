"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiErrorText, arabicLabel, arabicSystemText } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PageHeader,
  LoadingState,
  ErrorState,
  EmptyState,
  DateText,
} from "@/components/admin";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  link?: string;
  createdAt: string;
}

/** Badge variant per notification type (tags, not backend statuses). */
function typeBadge(type: string) {
  return type === "order" ? "primary" : type === "support" ? "info" : "outline";
}

export default function NotificationsPage() {
  const { data, error, loading, refreshing, reload, setData } = useAsync(
    async () => ((await apiClient.getNotifications()) as Notification[] | null) ?? [],
    [],
  );
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث الإشعارات");
  }, [error, data]);

  const notifications = data ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAsRead = async (id: string) => {
    if (markingId || markingAll) return;
    setMarkingId(id);
    try {
      await apiClient.markNotificationAsRead(id);
      setData((prev) => prev?.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch (e) {
      console.error("Error marking notification as read:", e);
      toast.error(`تعذّر تسجيل الإشعار كمقروء: ${apiErrorText(e)}`);
    } finally {
      setMarkingId(null);
    }
  };

  const markAllAsRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await apiClient.markAllNotificationsAsRead();
      setData((prev) => prev?.map((n) => ({ ...n, read: true })));
      toast.success("تم تسجيل جميع الإشعارات كمقروءة");
    } catch (e) {
      console.error("Error marking all as read:", e);
      toast.error(`تعذّر تسجيل جميع الإشعارات كمقروءة: ${apiErrorText(e)}`);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="الإشعارات"
        description={
          !data
            ? "تنبيهات الطلبات والدعم وباقي أحداث المنصة."
            : unreadCount > 0
              ? `${formatNumber(unreadCount)} إشعارات غير مقروءة`
              : "لا توجد إشعارات غير مقروءة."
        }
        actions={
          unreadCount > 0 ? (
            <Button variant="outline" onClick={markAllAsRead} disabled={markingAll}>
              {markingAll ? (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="me-2 h-4 w-4" />
              )}
              تسجيل الكل كمقروء
            </Button>
          ) : undefined
        }
      />

      {loading && !data ? (
        <LoadingState variant="list" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={<Bell />}
          title="لا توجد إشعارات"
          description="ستظهر هنا تنبيهات الطلبات الجديدة وتذاكر الدعم وباقي أحداث المنصة."
        />
      ) : (
        <ul
          className={cn("flex flex-col gap-3 transition-opacity", refreshing && "pointer-events-none opacity-60")}
          aria-busy={refreshing}
        >
          {notifications.map((notification) => (
            <li
              key={notification.id}
              className={cn(
                "rounded-md border bg-card p-4 shadow-sm",
                notification.read ? "border-border" : "border-primary/30 bg-accent",
              )}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <Badge variant={typeBadge(notification.type)}>{arabicLabel(notification.type)}</Badge>
                    {!notification.read && (
                      <span className="h-2 w-2 rounded-full bg-primary" aria-label="غير مقروء" title="غير مقروء" />
                    )}
                  </div>
                  <h3 className="font-semibold text-foreground">{arabicSystemText(notification.title)}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{arabicSystemText(notification.message)}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    <DateText value={notification.createdAt} withTime />
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {notification.link && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={notification.link}>عرض</Link>
                    </Button>
                  )}
                  {!notification.read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={markingId === notification.id || markingAll}
                      onClick={() => markAsRead(notification.id)}
                    >
                      {markingId === notification.id && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                      تسجيل كمقروء
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
