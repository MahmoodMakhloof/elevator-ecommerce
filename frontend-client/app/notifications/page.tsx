"use client";

/**
 * The customer's notifications inbox on the storefront (the apps have theirs:
 * customer `notifications`, business `account/notifications`). Each row opens
 * the page it is about (lib/notification-links.ts, same metadata as the app pushes).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { notificationHref } from "@/lib/notification-links";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface Notice {
  id: string;
  type: string | null;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  metadata?: unknown;
  link?: string | null;
}

export default function NotificationsPage() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const r = await apiClient.getNotifications(false);
      setItems(Array.isArray(r) ? r : (r?.notifications ?? []));
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/notifications");
  }, [sessionState, router]);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const open = async (n: Notice) => {
    if (!n.read) {
      setItems((cur) => cur?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? cur);
      void apiClient.markNotificationAsRead(n.id).catch(() => undefined);
    }
  };

  const markAll = async () => {
    try {
      await apiClient.markAllNotificationsAsRead();
      setItems((cur) => cur?.map((x) => ({ ...x, read: true })) ?? cur);
    } catch {
      setError(true);
    }
  };

  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  return (
    <PageContainer>
      <PageHeader
        title={L("الإشعارات", "Notifications")}
        actions={
          items?.some((n) => !n.read) ? (
            <Button variant="outline" size="sm" onClick={() => void markAll()}>
              <CheckCheck className="size-4" />
              {L("تعليم الكل كمقروء", "Mark all as read")}
            </Button>
          ) : null
        }
      />
      {error && (
        <p className="my-4 text-sm text-destructive">
          {L("تعذّر تحميل الإشعارات.", "Could not load notifications.")}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            {L("إعادة المحاولة", "Retry")}
          </button>
        </p>
      )}
      {!items && !error && (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}
      {items?.length === 0 && <EmptyState
          icon={<Bell className="size-6" />}
          title={L("لا توجد إشعارات بعد", "No notifications yet")}
          description={L("ستصلك هنا العروض وتحديثات طلباتك.", "Offers and updates on your requests will show up here.")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild>
                <Link href="/market/requests">{L("طلباتي", "My orders")}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/support">{L("الدعم والمساعدة", "Support & help")}</Link>
              </Button>
            </div>
          }
        />}
      {items && items.length > 0 && (
        <ul className="mt-4 divide-y rounded-lg border bg-card">
          {items.map((n) => {
            const href = notificationHref(n);
            const body = (
              <div className="flex items-start gap-3 p-4">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-electric"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.read ? "" : "font-semibold"}`}>{n.title}</p>
                  {n.message && <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{n.message}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{fmt(n.createdAt)}</p>
                </div>
              </div>
            );
            return (
              <li key={n.id}>
                {href ? (
                  <Link href={href} onClick={() => void open(n)} className="block hover:bg-muted/40">
                    {body}
                  </Link>
                ) : (
                  <button type="button" onClick={() => void open(n)} className="block w-full text-start hover:bg-muted/40">
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </PageContainer>
  );
}
