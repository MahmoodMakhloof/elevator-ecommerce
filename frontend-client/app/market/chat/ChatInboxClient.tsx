"use client";

/** «محادثاتي»: the customer's managed-market conversations, newest first, with unread badges. */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { ChatThreadRow } from "@/lib/market-chat/types";
import { AppBar } from "@/components/v2/AppBar";
import { ErrorState, SignInState, StateView, useOnReconnect } from "@/components/v2/StateView";

export function ChatInboxClient() {
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<ChatThreadRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/market/chat");
  }, [sessionState, router]);

  const load = useCallback(() => {
    setError(null);
    apiClient.marketChat
      .threads({ side: "customer", limit: 50 })
      .then((r) => setItems(r.items))
      .catch(() => setError("تعذّر تحميل المحادثات"));
  }, []);
  useEffect(() => {
    if (user) load();
  }, [user, load]);
  useOnReconnect(load);

  if (sessionState === "anonymous") return <SignInState redirect="/market/chat" />;

  return (
    <div data-v2 className="mx-auto flex max-w-xl flex-col gap-3 px-4 pb-10">
      <AppBar title="محادثاتي" back={{ href: "/market/requests", label: "رجوع" }} as="h1" />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !items ? (
        <p className="p-6 text-center text-sm text-muted-foreground">…</p>
      ) : items.length === 0 ? (
        <StateView icon={<MessageCircle />} title="مفيش محادثات لسه" body="لما تفتح محادثة مع تاجر من عروض طلبك هتلاقيها هنا." />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((t) => (
            <li key={t.id}>
              <Link href={`/market/chat/${t.id}`} className="focus-ring flex min-h-14 items-center gap-3 rounded-lg bg-card p-3 shadow-1">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
                  <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{t.counterpart} · {t.requestTitle}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.lastMessagePreview ?? "ابدأ المحادثة"}</span>
                </span>
                {t.unread > 0 ? (
                  <span aria-label={`${t.unread} رسالة جديدة`} className="grid min-w-6 place-items-center rounded-full bg-action px-2 text-xs font-bold text-action-foreground">
                    {t.unread}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
