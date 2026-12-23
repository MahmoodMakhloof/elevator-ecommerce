"use client";

/** «المحادثات»: the trader's managed-market conversations with customers (anonymous «العميل»), newest first. */
import * as React from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { RoleGate } from "@/components/RoleGate";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/portal";
import { apiClient } from "@/lib/api/client";
import type { ChatThreadRow } from "@/lib/market-chat/types";
import { counted } from "@/lib/i18n/nouns";

export default function MarketChatInboxPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <Inbox />
    </RoleGate>
  );
}

function Inbox() {
  const [items, setItems] = React.useState<ChatThreadRow[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const load = React.useCallback(() => {
    setFailed(false);
    apiClient.marketChat
      .threads({ side: "trader", limit: 50 })
      .then((r) => setItems(r.items))
      .catch(() => setFailed(true));
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="المحادثات" description="محادثاتك مع العملاء على الطلبات التي قدّمت عليها عروضًا. يتم الدفع والتسليم من هنا." backHref="/dashboard/market" backLabel="السوق المفتوح" />
      {failed ? (
        <ErrorState onRetry={load} />
      ) : !items ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState icon={<MessageCircle />} title="لا محادثات بعد" description="تظهر هنا عندما تقدّم عرضًا على طلب في السوق المُدار." />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((t) => (
            <li key={t.id}>
              <Link href={`/dashboard/market/chat/${t.id}`} className="flex min-h-14 items-center gap-3 rounded-lg bg-card p-3 shadow-1">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
                  <MessageCircle aria-hidden className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{t.requestTitle}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.lastMessagePreview ?? "ابدأ المحادثة"}</span>
                </span>
                {t.unread > 0 ? (
                  <span aria-label={counted("رسالة جديدة", String(t.unread))} className="grid min-w-6 place-items-center rounded-full bg-action px-2 text-xs font-bold text-action-foreground">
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
