"use client";

/**
 * «المحادثات المُدارة»: read-only view of the managed market's conversations (disputes) and of the users who
 * tried to swap phone numbers or links (masked attempts). The admin never writes here. The original text of a
 * masked message and the sender ids are admin-only (the customer and the trader only ever read the masked text).
 */
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader, Section, LoadingState, ErrorState, EmptyState, DateText, ResponsiveTable, StatusBadge, FilterTabs, Pagination } from "@/components/admin";
import { useAsync } from "@/lib/use-async";
import { marketCompleteAdmin, type ChatThreadRow } from "@/lib/market-complete";

export default function MarketChatPage() {
  const [tab, setTab] = useState<"threads" | "flags">("threads");
  return (
    <div className="space-y-6">
      <PageHeader
        title="المحادثات المُدارة"
        description="محادثات العملاء والتجار في السوق المُدار للقراءة فقط (للنزاعات)، وقائمة اللي حاولوا يبعتوا أرقام أو روابط. العميل والتاجر بيشوفوا النص المحجوب بس."
      />
      <FilterTabs value={tab} onChange={setTab} options={[{ value: "threads", label: "المحادثات" }, { value: "flags", label: "محاولات تبادل الأرقام" }]} />
      {tab === "threads" ? <Threads /> : <Flags />}
    </div>
  );
}

function Threads() {
  const [page, setPage] = useState(1);
  const [userId, setUserId] = useState<string | undefined>();
  const [open, setOpen] = useState<ChatThreadRow | null>(null);
  const list = useAsync(() => marketCompleteAdmin.chatThreads({ page, limit: 20, userId }), [page, userId]);
  if (list.loading) return <LoadingState />;
  if (list.error) return <ErrorState error={list.error} />;
  const data = list.data!;
  return (
    <div className="space-y-4">
      {userId ? (
        <p className="text-sm text-muted-foreground">
          محادثات مستخدم واحد · <button className="underline" onClick={() => { setUserId(undefined); setPage(1); }}>عرض الكل</button>
        </p>
      ) : null}
      <Section title={`المحادثات (${data.total})`}>
        <ResponsiveTable
          data={data.items}
          getRowKey={(r) => r.id}
          onRowClick={setOpen}
          empty={<EmptyState title="مفيش محادثات لسه" description="بتظهر هنا أول ما تاجر يقدّم عرض على طلب في السوق المُدار." />}
          columns={[
            { key: "req", header: "الطلب", mobile: "title", cell: (r) => `${r.requestReference} · ${r.requestTitle}` },
            { key: "status", header: "حالة الطلب", mobile: "badge", cell: (r) => <StatusBadge status={r.requestStatus} /> },
            { key: "customer", header: "العميل", cell: (r) => r.customer.name ?? r.customer.phone ?? r.customer.id },
            { key: "trader", header: "التاجر", cell: (r) => r.trader.companyName },
            { key: "msgs", header: "رسائل", cell: (r) => r.messages },
            { key: "att", header: "محاولات حجب", cell: (r) => (r.maskAttempts ? <StatusBadge status="WARNING" tone="warning" label={String(r.maskAttempts)} /> : "0") },
            { key: "last", header: "آخر رسالة", mobile: "subtitle", cell: (r) => (r.lastMessageAt ? <DateText value={r.lastMessageAt} /> : "—") },
          ]}
        />
        <Pagination page={data.page} total={data.total} pageSize={data.limit} onPageChange={setPage} />
      </Section>
      {open ? <ThreadViewer thread={open} onClose={() => setOpen(null)} onUser={(id) => { setUserId(id); setPage(1); setOpen(null); }} /> : null}
    </div>
  );
}

function ThreadViewer({ thread, onClose, onUser }: { thread: ChatThreadRow; onClose: () => void; onUser: (id: string) => void }) {
  const msgs = useAsync(() => marketCompleteAdmin.chatMessages(thread.id, { limit: 100 }), [thread.id]);
  return (
    <Section title={`محادثة ${thread.requestReference}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>العميل: {thread.customer.name ?? thread.customer.id}{thread.customer.phone ? ` (${thread.customer.phone})` : ""}</span>
        <span>·</span>
        <span>التاجر: {thread.trader.companyName}</span>
        <Link className="underline" href={`/dashboard/part-requests/${thread.requestId}`}>الطلب</Link>
        <Button size="sm" variant="outline" onClick={() => onUser(thread.customer.id)}>محادثات العميل</Button>
        <Button size="sm" variant="outline" onClick={() => onUser(thread.trader.userId)}>محادثات التاجر</Button>
        <Button size="sm" variant="ghost" onClick={onClose}>إغلاق</Button>
      </div>
      {msgs.loading ? <LoadingState /> : msgs.error ? <ErrorState error={msgs.error} /> : (
        <ol className="space-y-2">
          {msgs.data!.items.map((m) => (
            <li key={m.id} className={`rounded-lg border p-3 text-sm ${m.senderRole === "SYSTEM" ? "bg-muted/40 text-muted-foreground" : m.senderRole === "TRADER" ? "bg-surface" : "bg-card"}`}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{m.senderRole === "CUSTOMER" ? "العميل" : m.senderRole === "TRADER" ? "التاجر" : "النظام"}</span>
                <DateText value={m.createdAt} />
              </div>
              <p className="whitespace-pre-wrap">{m.body || (m.attachments.length ? "صورة" : "")}</p>
              {m.attachments.map((a) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={a.url} src={a.url} alt="" className="mt-2 max-h-40 rounded-md border" />
              ))}
              {m.rawBody ? (
                <p className="mt-2 rounded-md bg-warning-soft p-2 text-xs text-warning-text">
                  الأصلي قبل الحجب: <span dir="auto">{m.rawBody}</span>
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

function Flags() {
  const flags = useAsync(() => marketCompleteAdmin.chatFlags(), []);
  if (flags.loading) return <LoadingState />;
  if (flags.error) return <ErrorState error={flags.error} />;
  const data = flags.data!;
  return (
    <Section title={`مستخدمين وصلوا ${data.threshold} محاولات أو أكتر آخر ${data.windowDays} يوم`}>
      <ResponsiveTable
        data={data.items}
        getRowKey={(r) => r.userId}
        empty={<EmptyState title="مفيش حد وصل للحد" description="الحد بيتظبط من إعدادات السوق ← «عدد محاولات تبادل الأرقام»." />}
        columns={[
          { key: "name", header: "المستخدم", mobile: "title", cell: (r) => r.name ?? r.userId },
          { key: "role", header: "الدور", mobile: "badge", cell: (r) => (r.role === "TRADER" ? "تاجر" : "عميل") },
          { key: "phone", header: "الهاتف", cell: (r) => r.phone ?? "—" },
          { key: "n", header: "المحاولات", cell: (r) => r.attempts },
          { key: "last", header: "آخر محاولة", mobile: "subtitle", cell: (r) => (r.lastAttemptAt ? <DateText value={r.lastAttemptAt} /> : "—") },
        ]}
      />
    </Section>
  );
}
