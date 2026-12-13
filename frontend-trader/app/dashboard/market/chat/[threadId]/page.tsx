"use client";

/** One conversation with an anonymous customer, from a managed request the trader offered on. */
import * as React from "react";
import { useParams } from "next/navigation";
import { RoleGate } from "@/components/RoleGate";
import { PageHeader } from "@/components/portal";
import { ChatThread } from "@/components/market/chat/ChatThread";
import { InvoiceCard, InvoiceComposer } from "@/components/market/chat/InvoiceCard";
import { apiClient, API_BASE_URL } from "@/lib/api/client";
import type { ChatThreadMeta } from "@/lib/market-chat/types";

export default function MarketChatRoomPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <Room />
    </RoleGate>
  );
}

function Room() {
  const { threadId } = useParams<{ threadId: string }>();
  const [meta, setMeta] = React.useState<ChatThreadMeta | null>(null);
  React.useEffect(() => {
    apiClient.marketChat.thread(threadId).then(setMeta).catch(() => undefined);
  }, [threadId]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={meta?.requestTitle ?? "محادثة"} backHref="/dashboard/market/chat" backLabel="المحادثات" />
      <ChatThread api={apiClient.marketChat} threadId={threadId} apiUrl={API_BASE_URL} app="trader" mine="TRADER"
        className="mx-auto w-full max-w-2xl"
        renderInvoice={(id, k) => <InvoiceCard invoiceId={id} refreshKey={k} />}
        toolbar={meta?.chatOpen === false ? null : <InvoiceComposer threadId={threadId} />}
      />
    </div>
  );
}
