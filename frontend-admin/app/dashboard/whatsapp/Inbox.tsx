"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Bell,
  Bot,
  Building2,
  Check,
  Clock,
  Hand,
  Info,
  FilePlus2,
  Loader2,
  MessageCircle,
  Search,
  Send,
  UserRound,
} from "lucide-react";
import {
  apiClient,
  type WhatsAppConversationMode,
  type WhatsAppConversationSummary,
  type WhatsAppMessage,
  type WhatsAppMessageKind,
} from "@/lib/api/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConciergeForm } from "@/components/market/ConciergeForm";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import { SegmentedControl } from "@/components/admin";
import { Linkified, clockTime, conversationTitle, formatPhone, relativeTime, usePolling, errorMessage } from "./whatsapp-utils";
import { LoadingState } from "@/components/admin/loading-state";

const LIST_LIMIT = 30;
const THREAD_LIMIT = 50;
const MAX_REPLY = 3000;
const POLL_MS = 5000;

type ModeFilter = "ALL" | WhatsAppConversationMode;

const MODE_FILTERS: Array<{ value: ModeFilter; label: string }> = [
  { value: "ALL", label: "الكل" },
  { value: "BOT", label: "البوت" },
  { value: "HUMAN", label: "موظف" },
];

const KIND_STYLE: Record<
  Exclude<WhatsAppMessageKind, "SYSTEM">,
  { label: string; icon: typeof Bot; bubble: string }
> = {
  CUSTOMER: {
    label: "العميل",
    icon: UserRound,
    bubble: "bg-muted border-border",
  },
  AI: {
    label: "البوت",
    icon: Bot,
    bubble: "bg-info-soft border-info/30",
  },
  AGENT: {
    label: "موظف",
    icon: Hand,
    bubble: "bg-success-soft border-success/30",
  },
  NOTIFICATION: {
    label: "إشعار",
    icon: Bell,
    bubble: "bg-warning-soft border-warning/30",
  },
};

function ModeChip({ mode, className }: { mode: WhatsAppConversationMode; className?: string }) {
  return mode === "HUMAN" ? (
    <Badge
      variant="outline"
      className={cn("border-success/30 bg-success-soft text-success", className)}
    >
      <Hand />
      موظف
    </Badge>
  ) : (
    <Badge
      variant="outline"
      className={cn("border-info/30 bg-info-soft text-info", className)}
    >
      <Bot />
      البوت
    </Badge>
  );
}

function TraderBadge({ companyName }: { companyName: string }) {
  return (
    <Badge variant="secondary" className="max-w-40 truncate" title={companyName}>
      <Building2 />
      <span className="truncate">مورد: {companyName}</span>
    </Badge>
  );
}

function OutStatus({ message }: { message: WhatsAppMessage }) {
  if (message.direction !== "OUT") return null;
  switch (message.status) {
    case "QUEUED":
      return (
        <span className="inline-flex items-center gap-1" title="في طابور الإرسال">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">في طابور الإرسال</span>
        </span>
      );
    case "SENT":
      return (
        <span className="inline-flex items-center" title="أُرسلت">
          <Check className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">أُرسلت</span>
        </span>
      );
    case "FAILED":
      return (
        <span
          className="inline-flex items-center gap-1 font-medium text-destructive"
          title={message.error ?? "فشل الإرسال"}
        >
          <AlertCircle className="h-3.5 w-3.5" aria-hidden />
          فشل الإرسال
        </span>
      );
    case "SKIPPED":
      return (
        <span className="inline-flex items-center gap-1" title={message.error ?? "اتلغت ومتبعتتش"}>
          <Ban className="h-3.5 w-3.5" aria-hidden />
          متبعتتش
        </span>
      );
    default:
      return null;
  }
}

/** The signed media link is a path on the API host when the server has no BACKEND_URL: make it absolute. */
function mediaSrc(url: string): string {
  if (!url.startsWith("/")) return url;
  const api = process.env.NEXT_PUBLIC_API_URL || "";
  try {
    return `${new URL(api).origin}${url}`;
  } catch {
    return url;
  }
}

function MessageMedia({ media }: { media: NonNullable<WhatsAppMessage["media"]> }) {
  const src = mediaSrc(media.url);
  return media.kind === "IMAGE" ? (
    <a href={src} target="_blank" rel="noopener noreferrer" className="mb-1 block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="صورة من العميل" loading="lazy" className="max-h-64 max-w-full rounded-lg object-contain" />
    </a>
  ) : (
    <audio controls preload="none" src={src} className="mb-1 h-10 w-full max-w-xs" />
  );
}

function MessageBubble({ message }: { message: WhatsAppMessage }) {
  if (message.kind === "SYSTEM") {
    return (
      <div className="flex justify-center">
        <div className="flex max-w-[85%] items-start gap-1.5 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="whitespace-pre-wrap break-words" dir="auto">
            <Linkified text={message.body} />
          </span>
        </div>
      </div>
    );
  }

  const style = KIND_STYLE[message.kind] ?? KIND_STYLE.CUSTOMER;
  const Icon = style.icon;
  const outgoing = message.direction === "OUT";

  return (
    <div className={cn("flex", outgoing ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl border px-3.5 py-2 shadow-xs md:max-w-[75%]",
          style.bubble,
          outgoing ? "rounded-es-sm" : "rounded-ss-sm",
          message.status === "FAILED" && "border-destructive/60",
        )}
      >
        {outgoing && (
          <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {style.label}
          </div>
        )}
        {message.media && <MessageMedia media={message.media} />}
        {message.body && (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed" dir="auto">
            <Linkified text={message.body} />
          </p>
        )}
        <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-muted-foreground">
          <time dateTime={message.sentAt ?? message.createdAt}>{clockTime(message.sentAt ?? message.createdAt)}</time>
          <OutStatus message={message} />
        </div>
      </div>
    </div>
  );
}

/** Merges two message lists by id (newer copy wins) and keeps them oldest-first. */
function mergeMessages(current: WhatsAppMessage[], incoming: WhatsAppMessage[]): WhatsAppMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

function sortConversations(list: WhatsAppConversationSummary[]) {
  return [...list].sort(
    (a, b) => new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime(),
  );
}

interface Props {
  handoffHours: number;
}

export function Inbox({ handoffHours }: Props) {
  // --- Conversation list ---------------------------------------------------
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("ALL");
  const [conversations, setConversations] = useState<WhatsAppConversationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pagesLoaded, setPagesLoaded] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const listRequest = useRef(0);
  const resetting = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const listParams = useCallback(
    (page: number) => ({
      search: debouncedSearch || undefined,
      mode: modeFilter === "ALL" ? undefined : modeFilter,
      page,
      limit: LIST_LIMIT,
    }),
    [debouncedSearch, modeFilter],
  );

  // Refreshes page 1 and folds it into whatever older pages are already on
  // screen, so polling never collapses a list the admin scrolled through.
  const refreshList = useCallback(
    async (reset = false) => {
      // A background tick must not merge the previous filter's rows into a
      // list that is being reloaded for a new search or mode.
      if (!reset && resetting.current) return;
      if (reset) resetting.current = true;
      const token = ++listRequest.current;
      try {
        const res = await apiClient.getWhatsAppConversations(listParams(1));
        if (token !== listRequest.current) return;
        setTotal(res.total);
        setConversations((prev) => {
          if (reset) return res.items;
          const fresh = new Set(res.items.map((c) => c.id));
          return sortConversations([...res.items, ...prev.filter((c) => !fresh.has(c.id))]);
        });
        if (reset) setPagesLoaded(1);
      } catch (error) {
        if (reset) toast.error(errorMessage(error, "تعذّر تحميل المحادثات"));
      } finally {
        if (token === listRequest.current) {
          resetting.current = false;
          setListLoading(false);
        }
      }
    },
    [listParams],
  );

  useEffect(() => {
    setListLoading(true);
    void refreshList(true);
  }, [refreshList]);

  usePolling(() => void refreshList(false), POLL_MS);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = pagesLoaded + 1;
      const res = await apiClient.getWhatsAppConversations(listParams(next));
      setTotal(res.total);
      setConversations((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...res.items.filter((c) => !seen.has(c.id))];
      });
      setPagesLoaded(next);
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر تحميل المزيد"));
    } finally {
      setLoadingMore(false);
    }
  };

  // --- Open thread ---------------------------------------------------------
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<WhatsAppConversationSummary | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [reply, setReply] = useState("");
  const [openRequest, setOpenRequest] = useState(false);
  const [sending, setSending] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);

  const selectedRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const preserveScroll = useRef<number | null>(null);

  const loadThread = useCallback(async (id: string, initial: boolean) => {
    try {
      const res = await apiClient.getWhatsAppMessages(id, { limit: THREAD_LIMIT });
      if (selectedRef.current !== id) return; // admin already moved on
      setConversation(res.conversation);
      setMessages((prev) => (initial ? res.messages : mergeMessages(prev, res.messages)));
      if (initial) setHasOlder(res.messages.length >= THREAD_LIMIT);
      // Opening the thread resets unread on the server; mirror it locally.
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unread: 0, mode: res.conversation.mode } : c)));
    } catch (error) {
      if (initial && selectedRef.current === id) toast.error(errorMessage(error, "تعذّر تحميل المحادثة"));
    } finally {
      if (initial && selectedRef.current === id) setThreadLoading(false);
    }
  }, []);

  const openConversation = (c: WhatsAppConversationSummary) => {
    if (c.id === selectedId) return;
    selectedRef.current = c.id;
    setSelectedId(c.id);
    setConversation(c);
    setMessages([]);
    setReply("");
    setHasOlder(false);
    setThreadLoading(true);
    stickToBottom.current = true;
    void loadThread(c.id, true);
  };

  const closeConversation = () => {
    selectedRef.current = null;
    setSelectedId(null);
    setConversation(null);
    setMessages([]);
  };

  usePolling(
    () => {
      if (selectedRef.current) void loadThread(selectedRef.current, false);
    },
    POLL_MS,
    selectedId !== null,
  );

  const loadOlder = async () => {
    const id = selectedRef.current;
    if (!id || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const res = await apiClient.getWhatsAppMessages(id, { before: messages[0].createdAt, limit: THREAD_LIMIT });
      if (selectedRef.current !== id) return;
      preserveScroll.current = scrollRef.current?.scrollHeight ?? null;
      stickToBottom.current = false;
      setMessages((prev) => mergeMessages(prev, res.messages));
      setHasOlder(res.messages.length >= THREAD_LIMIT);
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر تحميل الرسائل الأقدم"));
    } finally {
      setLoadingOlder(false);
    }
  };

  // Keep the view pinned to the newest message unless the admin scrolled up
  // to read history; when older messages are prepended, hold the position.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (preserveScroll.current !== null) {
      el.scrollTop += el.scrollHeight - preserveScroll.current;
      preserveScroll.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const onThreadScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const sendReply = async () => {
    const id = selectedRef.current;
    const text = reply.trim();
    if (!id || !text || text.length > MAX_REPLY || sending) return;
    setSending(true);
    try {
      const msg = await apiClient.replyWhatsApp(id, text);
      setReply("");
      stickToBottom.current = true;
      setMessages((prev) => mergeMessages(prev, [msg]));
      setConversation((c) => (c ? { ...c, mode: "HUMAN" } : c));
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, mode: "HUMAN" } : c)));
      void loadThread(id, false);
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر إرسال الرد"));
    } finally {
      setSending(false);
    }
  };

  const toggleMode = async () => {
    if (!conversation) return;
    const next: WhatsAppConversationMode = conversation.mode === "HUMAN" ? "BOT" : "HUMAN";
    setSwitchingMode(true);
    try {
      const updated = await apiClient.setWhatsAppMode(conversation.id, next);
      const mode = updated?.mode ?? next;
      setConversation((c) => (c ? { ...c, ...updated, mode } : c));
      setConversations((prev) => prev.map((c) => (c.id === conversation.id ? { ...c, mode } : c)));
      toast.success(next === "HUMAN" ? "استلمت المحادثة، ولن يرد عليها البوت" : "عادت المحادثة إلى البوت");
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر تغيير وضع المحادثة"));
    } finally {
      setSwitchingMode(false);
    }
  };

  const replyTooLong = reply.length > MAX_REPLY;
  const canSend = reply.trim().length > 0 && !replyTooLong && !sending;

  return (
    <Card className="gap-0 overflow-hidden border-2 py-0 shadow-lg">
      <div className="flex items-center gap-2 border-b px-4 py-3 md:px-6">
        <MessageCircle className="h-5 w-5" />
        <h2 className="text-lg font-semibold">المحادثات</h2>
        <span className="text-sm text-muted-foreground">({formatNumber(total)})</span>
      </div>

      <div className="grid h-[calc(100dvh-10rem)] min-h-[520px] md:h-[680px] md:grid-cols-[340px_1fr]">
        {/* List pane */}
        <div className={cn("flex min-h-0 flex-col border-e", selectedId && "hidden md:flex")}>
          <div className="space-y-2 border-b p-3">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="ابحث بالاسم أو الرقم..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-9"
              />
            </div>
            <SegmentedControl
              value={modeFilter}
              onChange={setModeFilter}
              options={MODE_FILTERS}
              ariaLabel="تصفية حسب الوضع"
              className="w-full"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {listLoading ? (
              <LoadingState variant="list" count={6} className="p-3" />
            ) : conversations.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-muted-foreground">
                <MessageCircle className="h-10 w-10 opacity-40" />
                {debouncedSearch || modeFilter !== "ALL" ? "لا توجد محادثات مطابقة للبحث" : "لا توجد محادثات بعد"}
              </div>
            ) : (
              <ul>
                {conversations.map((c) => {
                  const active = c.id === selectedId;
                  const preview = c.lastMessage;
                  const phone = formatPhone(c.phone);
                  const title = conversationTitle(c);
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => openConversation(c)}
                        className={cn(
                          "flex w-full flex-col gap-1 border-b border-border px-3 py-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          active ? "bg-muted" : "hover:bg-muted/50",
                        )}
                      >
                        <div className="flex w-full items-center gap-2">
                          <span className={cn("truncate font-medium", c.unread > 0 && "font-bold")} dir="auto">
                            {title}
                          </span>
                          <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                            {relativeTime(c.lastMessageAt)}
                          </span>
                        </div>
                        {c.displayName && phone && (
                          <span className="text-xs text-muted-foreground" dir="ltr">
                            {phone}
                          </span>
                        )}
                        <div className="flex w-full items-center gap-2">
                          <span
                            className={cn(
                              "line-clamp-1 flex-1 text-sm",
                              c.unread > 0 ? "text-foreground" : "text-muted-foreground",
                            )}
                            dir="auto"
                          >
                            {preview
                              ? `${preview.direction === "OUT" ? (KIND_STYLE[preview.kind as keyof typeof KIND_STYLE]?.label ?? "النظام") + ": " : ""}${preview.body}`
                              : "—"}
                          </span>
                          {c.unread > 0 && (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-success px-1.5 text-xs font-semibold text-success-foreground">
                              {c.unread > 99 ? "99+" : formatNumber(c.unread)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ModeChip mode={c.mode} />
                          {c.trader && <TraderBadge companyName={c.trader.companyName} />}
                        </div>
                      </button>
                    </li>
                  );
                })}
                {conversations.length < total && (
                  <li className="p-3">
                    <Button variant="outline" size="sm" className="w-full" onClick={loadMore} disabled={loadingMore}>
                      {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                      عرض محادثات أكتر
                    </Button>
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>

        {/* Thread pane */}
        <div className={cn("flex min-h-0 min-w-0 flex-col", !selectedId && "hidden md:flex")}>
          {!conversation ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
              <MessageCircle className="h-12 w-12 opacity-40" />
              اختر محادثة من القائمة لعرض الرسائل والرد عليها.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 border-b px-3 py-3 md:px-4">
                <Button variant="ghost" size="icon" className="md:hidden" onClick={closeConversation} aria-label="رجوع للمحادثات">
                  <ArrowRight className="h-5 w-5" />
                </Button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold" dir="auto">
                      {conversationTitle(conversation)}
                    </span>
                    <ModeChip mode={conversation.mode} />
                    {conversation.trader && <TraderBadge companyName={conversation.trader.companyName} />}
                  </div>
                  {formatPhone(conversation.phone) && (
                    <span className="text-xs text-muted-foreground" dir="ltr">
                      {formatPhone(conversation.phone)}
                    </span>
                  )}
                  {conversation.mode === "HUMAN" && conversation.humanUntil && (
                    <p className="text-xs text-muted-foreground">
                      سيعود البوت إلى الرد تلقائيًا {relativeTime(conversation.humanUntil)}
                    </p>
                  )}
                </div>
                {conversation.phone ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/dashboard/act-as?phone=${encodeURIComponent(`+${conversation.phone.replace(/\D/g, "")}`)}`}>اشتغل باسمه</Link>
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" onClick={() => setOpenRequest(true)}>
                  <FilePlus2 className="h-4 w-4" />
                  افتح طلب
                </Button>
                <Button
                  variant={conversation.mode === "HUMAN" ? "outline" : "default"}
                  size="sm"
                  onClick={toggleMode}
                  disabled={switchingMode}
                >
                  {switchingMode ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : conversation.mode === "HUMAN" ? (
                    <Bot className="h-4 w-4" />
                  ) : (
                    <Hand className="h-4 w-4" />
                  )}
                  {conversation.mode === "HUMAN" ? "إرجاع للبوت" : "استلام المحادثة"}
                </Button>
              </div>

              <div
                ref={scrollRef}
                onScroll={onThreadScroll}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-3 md:p-4"
              >
                {threadLoading ? (
                  <LoadingState variant="list" count={4} className="p-3" />
                ) : (
                  <>
                    {hasOlder && (
                      <div className="flex justify-center">
                        <Button variant="outline" size="sm" onClick={loadOlder} disabled={loadingOlder}>
                          {loadingOlder && <Loader2 className="h-4 w-4 animate-spin" />}
                          رسائل أقدم
                        </Button>
                      </div>
                    )}
                    {messages.length === 0 ? (
                      <p className="py-12 text-center text-sm text-muted-foreground">لا توجد رسائل في هذه المحادثة.</p>
                    ) : (
                      messages.map((m) => <MessageBubble key={m.id} message={m} />)
                    )}
                  </>
                )}
              </div>

              <form
                className="space-y-2 border-t p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendReply();
                }}
              >
                {conversation.mode === "BOT" && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    ردّك سيستلم المحادثة من البوت، ولن يرد عليها البوت لمدة{" "}
                    {formatNumber(handoffHours)} ساعة.
                  </p>
                )}
                <div className="flex items-end gap-2">
                  <Textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void sendReply();
                      }
                    }}
                    placeholder="اكتب ردّك… (Enter للإرسال، Shift+Enter لسطر جديد)"
                    rows={2}
                    dir="auto"
                    aria-invalid={replyTooLong}
                    className="max-h-40 min-h-11 resize-none"
                  />
                  <Button type="submit" size="icon" disabled={!canSend} aria-label="إرسال">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}
                  </Button>
                </div>
                {reply.length > MAX_REPLY - 300 && (
                  <p className={cn("text-xs", replyTooLong ? "text-destructive" : "text-muted-foreground")}>
                    {formatNumber(reply.length)} / {formatNumber(MAX_REPLY)} حرف
                  </p>
                )}
              </form>
            </>
          )}
        </div>
      </div>
      {conversation && (
        <Dialog open={openRequest} onOpenChange={setOpenRequest}>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>فتح طلب لهذا العميل</DialogTitle>
            </DialogHeader>
            <ConciergeForm
              key={conversation.id}
              source="WHATSAPP"
              initialPhone={conversation.phone ?? ""}
              conversationId={conversation.id}
              mediaMessages={messages.filter((m) => m.direction === "IN" && !!m.media)}
            />
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}
