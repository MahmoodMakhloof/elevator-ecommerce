"use client";

/**
 * «الرسائل» on the storefront, the same page as the app's tab: Montra's
 * assistant, support and WhatsApp first (guests too), then the notifications.
 * Each notification opens the page it is about (lib/notification-links.ts, same
 * metadata as the app pushes).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Bot, CheckCheck, LifeBuoy } from "lucide-react";
import { AccountGroup, AccountRow } from "@/components/account/AccountRow";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { PageContainer } from "@/components/layout/PageContainer";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SignInState } from "@/components/v2/StateView";
import { apiClient } from "@/lib/api/client";
import { openChat } from "@/lib/chat/open";
import { useI18n } from "@/lib/i18n";
import { notificationHref } from "@/lib/notification-links";
import { whatsappHref } from "@/lib/site-config";
import { useAuthStore } from "@/lib/store/auth.store";
import { useUnreadStore } from "@/lib/store/unread.store";
import { cn, keepCodes } from "@/lib/utils";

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

export default function MessagesPage() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const { user, sessionState } = useAuthStore();
  const { contact } = useSiteConfig();
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState(false);
  const whatsapp = whatsappHref(contact.whatsapp, L("السلام عليكم، أريد الاستفسار عن قطع غيار مصاعد.", "Hello, I'd like to ask about elevator spare parts."));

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
    if (user) void load();
  }, [user, load]);

  const open = async (n: Notice) => {
    if (!n.read) {
      setItems((cur) => cur?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? cur);
      useUnreadStore.getState().setCount(useUnreadStore.getState().count - 1);
      void apiClient.markNotificationAsRead(n.id).catch(() => undefined);
    }
  };

  const markAll = async () => {
    try {
      await apiClient.markAllNotificationsAsRead();
      setItems((cur) => cur?.map((x) => ({ ...x, read: true })) ?? cur);
      useUnreadStore.getState().setCount(0);
    } catch {
      setError(true);
    }
  };

  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  return (
    <PageContainer>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <PageHeader title={L("الرسائل", "Messages")} className="mb-0" />

        <AccountGroup>
          <AccountRow
            icon={Bot}
            tone="action"
            title={L("مساعد مونترا", "Montra's assistant")}
            subtitle={L("صف العطل أو اسأل عن قطعة", "Describe a fault or ask about a part")}
            onClick={() => openChat()}
          />
          <AccountRow
            icon={LifeBuoy}
            tone="action"
            title={L("الدعم", "Support")}
            subtitle={L("افتح طلب دعم وتابع الرد", "Open a support request and follow the reply")}
            href="/support"
          />
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="focus-ring flex min-h-16 w-full items-center gap-3 px-4 py-3 transition-colors duration-200 hover:bg-muted/50">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-success-soft text-success">
                <WhatsAppIcon className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[15px] font-medium leading-snug">{L("واتساب", "WhatsApp")}</span>
                <span className="text-[13px] leading-normal text-text-muted">{L("راسل فريق مونترا مباشرة", "Message Montra's team directly")}</span>
              </span>
            </a>
          ) : null}
        </AccountGroup>

        {sessionState === "anonymous" ? (
          <SignInState redirect="/notifications" />
        ) : (
          <section aria-labelledby="notices-title" className="flex flex-col gap-3">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h2 id="notices-title" className="m-0 text-[17px] font-bold leading-6">
                {L("الإشعارات", "Notifications")}
              </h2>
              {items?.some((n) => !n.read) ? (
                <Button variant="ghost" size="sm" className="text-action-text" onClick={() => void markAll()}>
                  <CheckCheck className="size-4" />
                  {L("تعليم الكل كمقروء", "Mark all as read")}
                </Button>
              ) : null}
            </div>
            {error ? (
              <p className="m-0 text-sm text-destructive">
                {L("تعذّر تحميل الإشعارات.", "Could not load notifications.")}{" "}
                <button type="button" className="focus-ring min-h-11 rounded-xs font-semibold underline" onClick={() => void load()}>
                  {L("إعادة المحاولة", "Retry")}
                </button>
              </p>
            ) : null}
            {!items && !error ? (
              <div className="flex flex-col gap-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : null}
            {items?.length === 0 ? (
              <EmptyState
                icon={<Bell className="size-6" />}
                title={L("لا توجد إشعارات بعد", "No notifications yet")}
                description={L("ستصلك هنا العروض وتحديثات طلباتك.", "Offers and updates on your requests will show up here.")}
                action={
                  <Button asChild>
                    <Link href="/requests">{L("طلباتي", "My requests")}</Link>
                  </Button>
                }
              />
            ) : null}
            {items && items.length > 0 ? (
              <ul className="m-0 list-none overflow-hidden rounded-lg bg-card p-0 shadow-1">
                {items.map((n, i) => {
                  const href = notificationHref(n);
                  const body = (
                    <span className="flex items-start gap-3 px-4 py-3 text-start">
                      <span aria-hidden className={cn("mt-2 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-electric")} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className={cn("text-[15px] leading-[1.6]", n.read ? "font-medium" : "font-bold")}>{n.title}</span>
                        {n.message ? <span className="whitespace-pre-line text-sm leading-[1.6] text-muted-foreground">{keepCodes(n.message)}</span> : null}
                        <span className="text-[13px] text-muted-foreground tabular">{fmt(n.createdAt)}</span>
                      </span>
                    </span>
                  );
                  const cls = cn("focus-ring block w-full hover:bg-muted/50", !n.read && "bg-action-soft/50");
                  return (
                    <li key={n.id} className={cn(i > 0 && "border-t border-divider!")}>
                      {href ? (
                        <Link href={href} onClick={() => void open(n)} className={cls}>
                          {body}
                        </Link>
                      ) : (
                        <button type="button" onClick={() => void open(n)} className={cls}>
                          {body}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        )}
      </div>
    </PageContainer>
  );
}
