"use client";

/** One conversation with an anonymous trader («تاجر #N»), from an offer of a managed request. */
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient, API_BASE_URL } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { ChatThreadMeta } from "@/lib/market-chat/types";
import { ChatThread } from "@/components/market/chat/ChatThread";
import { InvoiceCard } from "@/components/market/chat/InvoiceCard";
import { AppBar } from "@/components/v2/AppBar";
import { SignInState } from "@/components/v2/StateView";

export function ChatRoomClient() {
  const { threadId } = useParams<{ threadId: string }>();
  const router = useRouter();
  const { sessionState } = useAuthStore();
  const [meta, setMeta] = useState<ChatThreadMeta | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=/market/chat/${threadId}`);
  }, [sessionState, router, threadId]);
  useEffect(() => {
    if (sessionState !== "authenticated") return;
    apiClient.marketChat.thread(threadId).then(setMeta).catch(() => undefined);
  }, [sessionState, threadId]);

  if (sessionState === "anonymous") return <SignInState redirect={`/market/chat/${threadId}`} />;

  return (
    <div data-v2 className="mx-auto flex min-h-[calc(100dvh-120px)] max-w-xl flex-col gap-3 px-4 pb-6">
      <AppBar title={meta ? `${meta.counterpart} · ${meta.requestTitle}` : "محادثة"} back={{ href: meta ? `/market/requests/${meta.requestId}` : "/market/chat", label: "رجوع" }} as="h1" />
      <ChatThread api={apiClient.marketChat} threadId={threadId} apiUrl={API_BASE_URL} app="client" mine="CUSTOMER" renderInvoice={(id, k) => <InvoiceCard invoiceId={id} refreshKey={k} />} />
    </div>
  );
}
