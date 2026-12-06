"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Lock, RotateCcw, Send } from "lucide-react";

import {
  DateText,
  ErrorState,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { getBackendMessage, getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import {
  MESSAGE_MAX_LENGTH,
  canReply,
  isSupportCategory,
  mergeThread,
  parseAttachments,
  type ThreadMessage,
} from "@/lib/support";
import { resolveAssetUrl } from "@/lib/asset-url";
import type { SupportStatus, SupportTicket } from "@/lib/types/support";
import { cn, formatDate, formatNumber } from "@/lib/utils";

const POLL_MS = 30_000;

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { t, locale } = useI18n();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [ticketError, setTicketError] = useState<unknown>(null);
  const [status, setStatus] = useState<SupportStatus | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[] | null>(null);
  const [messagesError, setMessagesError] = useState<unknown>(null);

  const loadMessages = useCallback(async () => {
    if (!id) return;
    try {
      const server = await apiClient.getTicketMessages(id);
      setMessages((local) => mergeThread(server, local ?? []));
      setMessagesError(null);
      const latest = server[server.length - 1]?.ticketStatus;
      if (latest) setStatus(latest);
    } catch (err) {
      setMessagesError(err);
      setMessages((local) => local ?? []);
    }
  }, [id]);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    apiClient.getTicket(id).then(
      (data) => {
        if (cancelled) return;
        setTicket(data);
        setStatus(data.status);
        setTicketError(null);
      },
      (err: unknown) => {
        if (!cancelled) setTicketError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  // Load the thread now, then poll every 30s while the tab is visible and
  // catch up when it becomes visible again.
  useEffect(() => {
    if (!id) return;
    const first = setTimeout(() => void loadMessages(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadMessages();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadMessages();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, loadMessages]);

  if (ticketError && !ticket) {
    const code = getErrorStatus(ticketError);
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={t.support.title}
          backHref="/dashboard/support"
          backLabel={t.support.backToTickets}
          className="mb-0 md:mb-0"
        />
        <ErrorState
          title={t.support.loadOneError}
          error={ticketError}
          onRetry={
            code === 404 || code === 403
              ? undefined
              : () => {
                  setTicketError(null);
                  setAttempt((n) => n + 1);
                  void loadMessages();
                }
          }
        />
      </div>
    );
  }

  if (!ticket) return <TicketSkeleton />;

  const currentStatus = status ?? ticket.status;
  const categoryLabel = isSupportCategory(ticket.category)
    ? t.support.categories[ticket.category]
    : ticket.category || t.support.categoryNone;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={<span className="break-words">{ticket.title}</span>}
        meta={<StatusBadge kind="support" status={currentStatus} />}
        backHref="/dashboard/support"
        backLabel={t.support.backToTickets}
        className="mb-0 md:mb-0"
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{interpolate(t.support.openedOn, { date: formatDate(ticket.createdAt, { locale }) })}</span>
          </span>
        }
      />

      <Section title={t.support.threadLabel} flush>
        <Thread
          ticket={ticket}
          messages={messages}
          messagesError={messagesError}
          onRetryLoad={() => void loadMessages()}
        />
        <Composer
          ticketId={ticket.id}
          status={currentStatus}
          onOptimistic={(m) => setMessages((list) => [...(list ?? []), m])}
          onSettled={(tempId, next) =>
            setMessages((list) =>
              (list ?? []).map((m) => (m.id === tempId ? next : m)),
            )
          }
          onClosed={() => setStatus("CLOSED")}
        />
      </Section>
    </div>
  );
}

function Thread({
  ticket,
  messages,
  messagesError,
  onRetryLoad,
}: {
  ticket: SupportTicket;
  messages: ThreadMessage[] | null;
  messagesError: unknown;
  onRetryLoad: () => void;
}) {
  const { t } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const count = messages?.length ?? 0;

  // Keep the newest message in view when the thread grows.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);

  return (
    <div
      ref={scroller}
      role="log"
      aria-live="polite"
      aria-label={t.support.threadLabel}
      className="flex max-h-[60dvh] min-h-48 flex-col gap-4 overflow-y-auto bg-surface px-4 py-5 sm:px-5"
    >
      <Bubble
        mine
        author={t.support.originalMessage}
        body={ticket.message}
        createdAt={ticket.createdAt}
        attachments={parseAttachments(ticket.attachments)}
      />

      {messages === null ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-16 w-3/5 self-start rounded-md" />
          <Skeleton className="h-12 w-2/5 self-end rounded-md" />
        </div>
      ) : (
        messages.map((m) => (
          <Bubble
            key={m.id}
            mine={m.isMine}
            author={m.isMine ? t.support.you : m.authorRole === "ADMIN" ? t.support.supportTeam : m.authorName || t.support.supportTeam}
            body={m.body}
            createdAt={m.createdAt}
            pending={m.pending}
            failed={m.failed}
          />
        ))
      )}

      {messages !== null && messages.length === 0 && !messagesError ? (
        <p className="text-center text-sm text-muted-foreground">{t.support.noReplies}</p>
      ) : null}

      {messagesError ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <span>{t.support.messagesError}</span>
          <Button variant="ghost" size="sm" onClick={onRetryLoad}>
            <RotateCcw aria-hidden="true" />
            {t.common.retry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Bubble({
  mine,
  author,
  body,
  createdAt,
  pending,
  failed,
  attachments = [],
}: {
  mine: boolean;
  author: string;
  body: string;
  createdAt: string;
  pending?: boolean;
  failed?: boolean;
  /** Photos sent with the ticket (SupportTicket.attachments). */
  attachments?: string[];
}) {
  const { t } = useI18n();
  return (
    <div className={cn("flex w-full", mine ? "justify-end" : "justify-start")}>
      <div className={cn("flex max-w-[85%] flex-col gap-1 sm:max-w-[75%]", mine ? "items-end" : "items-start")}>
        <span className="px-1 text-xs font-medium text-muted-foreground">{author}</span>
        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-md px-3.5 py-2.5 text-sm leading-relaxed shadow-xs",
            mine
              ? "rounded-ee-sm bg-primary text-primary-foreground"
              : "rounded-es-sm border border-border bg-card text-card-foreground",
            pending && "opacity-70",
            failed && "border border-destructive bg-destructive-soft text-foreground",
          )}
        >
          {body}
        </div>
        {attachments.length ? (
          <ul className="flex flex-wrap gap-2" aria-label={t.support.attachments}>
            {attachments.map((url, i) => {
              const src = resolveAssetUrl(url) ?? url;
              return (
                <li key={`${url}-${i}`}>
                  <a
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block size-20 overflow-hidden rounded-md border border-border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={interpolate(t.support.attachmentOpen, { n: i + 1 })}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- API-hosted uploads */}
                    <img src={src} alt="" loading="lazy" className="size-full object-cover" />
                  </a>
                </li>
              );
            })}
          </ul>
        ) : null}
        <span className="px-1 text-xs text-muted-foreground">
          {failed ? (
            <span className="font-medium text-destructive">{t.support.notSent}</span>
          ) : pending ? (
            t.support.sendingMessage
          ) : (
            <DateText value={createdAt} withTime />
          )}
        </span>
      </div>
    </div>
  );
}

function Composer({
  ticketId,
  status,
  onOptimistic,
  onSettled,
  onClosed,
}: {
  ticketId: string;
  status: SupportStatus;
  onOptimistic: (m: ThreadMessage) => void;
  onSettled: (tempId: string, next: ThreadMessage) => void;
  onClosed: () => void;
}) {
  const { t, locale } = useI18n();
  const user = useAuthStore((s) => s.user);
  const inputId = useId();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailed, setLastFailed] = useState<ThreadMessage | null>(null);

  if (!canReply(status)) {
    return (
      <div className="flex items-center gap-2 border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
        <Lock className="size-4 shrink-0" aria-hidden="true" />
        <span>{t.support.closedNote}</span>
      </div>
    );
  }

  const trimmed = body.trim();
  const tooLong = trimmed.length > MESSAGE_MAX_LENGTH;

  const send = async (text: string, retryOf?: ThreadMessage) => {
    const tempId = retryOf?.id ?? `local-${Date.now()}`;
    const optimistic: ThreadMessage = {
      id: tempId,
      ticketId,
      authorUserId: user?.id ?? "",
      authorRole: user?.role ?? "TRADER",
      authorName: user?.name ?? null,
      isMine: true,
      body: text,
      createdAt: new Date().toISOString(),
      ticketStatus: status,
      pending: true,
    };
    if (retryOf) onSettled(tempId, optimistic);
    else onOptimistic(optimistic);
    setSending(true);
    setError(null);
    try {
      const saved = await apiClient.addTicketMessage(ticketId, text);
      onSettled(tempId, { ...saved, isMine: true });
      setLastFailed(null);
    } catch (err) {
      const failed = { ...optimistic, pending: false, failed: true };
      onSettled(tempId, failed);
      if (getErrorStatus(err) === 400 && /closed/i.test(getBackendMessage(err) ?? "")) {
        onClosed();
        return;
      }
      setLastFailed(failed);
      setError(getErrorMessage(err, t, t.support.sendError));
    } finally {
      setSending(false);
    }
  };

  const submit = () => {
    if (!trimmed || tooLong || sending) return;
    setBody("");
    void send(trimmed);
  };

  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-4 sm:px-5">
      {status === "RESOLVED" ? (
        <p className="flex items-start gap-2 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t.support.resolvedNote}
        </p>
      ) : null}
      <Label htmlFor={inputId} className="sr-only">
        {t.support.replyLabel}
      </Label>
      <Textarea
        id={inputId}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={t.support.replyPlaceholder}
        rows={3}
        aria-invalid={tooLong}
      />
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
          {lastFailed ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={sending}
              onClick={() => void send(lastFailed.body, lastFailed)}
            >
              <RotateCcw aria-hidden="true" />
              {t.support.retrySend}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span className={cn("text-xs", tooLong ? "font-medium text-destructive" : "text-muted-foreground")}>
          <span className="hidden sm:inline">{t.support.sendHint} · </span>
          <bdi dir="ltr" className="numeric">
            {interpolate(t.support.charCount, {
              count: formatNumber(trimmed.length, locale),
              max: formatNumber(MESSAGE_MAX_LENGTH, locale),
            })}
          </bdi>
        </span>
        <Button variant="electric" onClick={submit} disabled={!trimmed || tooLong || sending}>
          {sending ? <ButtonLoading /> : <Send className="rtl:-scale-x-100" aria-hidden="true" />}
          {t.support.send}
        </Button>
      </div>
    </div>
  );
}

function TicketSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status" aria-busy="true" className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <span className="sr-only">{t.ui.loading}</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="flex flex-col gap-4 rounded-md border border-border bg-card p-5">
        <Skeleton className="h-16 w-3/5 self-end rounded-md" />
        <Skeleton className="h-12 w-1/2 self-start rounded-md" />
        <Skeleton className="h-20 w-full rounded-md" />
      </div>
    </div>
  );
}
