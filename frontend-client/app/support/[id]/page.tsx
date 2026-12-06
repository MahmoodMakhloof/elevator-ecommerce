"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket, SupportStatus, SupportTicketMessage } from "@/lib/types";
import { assetUrl } from "@/lib/used/asset";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ArrowLeft,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
  Tag,
  CalendarDays,
  Paperclip,
  LifeBuoy,
  MessageCircle,
  Headset,
  ImagePlus,
  Send,
  X,
  Loader2,
  RotateCcw,
} from "lucide-react";

/** Same limits as POST /upload/image and the reply endpoint. */
const MAX_REPLY_PHOTOS = 4;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MESSAGE_MAX_LENGTH = 5000;
const POLL_MS = 30_000;

interface ReplyPhoto {
  file: File;
  preview: string;
}

/** Photo thumbnails; each opens the full image in a new tab. */
function PhotoThumbs({ urls, label, openLabel }: { urls: string[]; label: string; openLabel: (n: number) => string }) {
  if (!urls.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label={label}>
      {urls.map((url, i) => {
        const src = assetUrl(url) || url;
        return (
          <li key={`${url}-${i}`}>
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={openLabel(i + 1)}
              className="block size-20 overflow-hidden rounded-md border border-border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- API-hosted uploads */}
              <img src={src} alt="" loading="lazy" className="size-full object-cover" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const statusConfig: Record<
  SupportStatus,
  { ar: string; en: string; variant: BadgeProps["variant"]; icon: typeof Clock }
> = {
  OPEN: { ar: "مفتوحة", en: "Open", variant: "info", icon: MessageSquare },
  PENDING: { ar: "قيد المعالجة", en: "Pending", variant: "warning", icon: Clock },
  RESOLVED: { ar: "تم الحل", en: "Resolved", variant: "success", icon: CheckCircle },
  CLOSED: { ar: "مغلقة", en: "Closed", variant: "secondary", icon: XCircle },
};

export default function TicketDetailPage() {
  const router = useRouter();
  const params = useParams();
  // Waits for the session check before deciding (a direct load used to see
  // no user yet and bounce signed-in customers to /login).
  const { ready, user } = useRequireAuth();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const config = useSiteConfig();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<SupportTicketMessage[] | null>(null);
  const [messagesError, setMessagesError] = useState(false);
  const [status, setStatus] = useState<SupportStatus | null>(null);
  const [reply, setReply] = useState("");
  const [photos, setPhotos] = useState<ReplyPhoto[]>([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const photosRef = useRef<ReplyPhoto[]>([]);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const ticketId = params.id as string | undefined;
  const loadMessages = useCallback(async () => {
    if (!ticketId) return;
    try {
      const list: SupportTicketMessage[] = await apiClient.getTicketMessages(ticketId);
      setMessages(list);
      setMessagesError(false);
      const latest = list[list.length - 1]?.ticketStatus;
      if (latest) setStatus(latest);
    } catch {
      setMessagesError(true);
      setMessages((prev) => prev ?? []);
    }
  }, [ticketId]);

  // Thread now, then every 30s while the tab is visible.
  useEffect(() => {
    if (!ready || !ticketId) return;
    void loadMessages();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadMessages();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [ready, ticketId, loadMessages]);

  useEffect(() => {
    if (!ready) return;
    if (params.id) {
      fetchTicket(params.id as string);
    }
  }, [ready, params.id]);

  const fetchTicket = async (id: string) => {
    try {
      const data = await apiClient.getTicket(id);
      setTicket(data);
    } catch (error) {
      console.error("Failed to fetch ticket:", error);
      router.push("/support");
    } finally {
      setLoading(false);
    }
  };

  if (!ready || !user) return null;

  if (loading) {
    return (
      <div className="container mx-auto max-w-3xl px-3 sm:px-5 lg:px-8 py-8 lg:py-16">
        <div className="space-y-4">
          <Skeleton className="h-9 w-40 rounded-md" />
          <Skeleton className="h-20 rounded-md" />
          <Skeleton className="h-32 rounded-md" />
          <Skeleton className="h-24 rounded-md" />
          <Skeleton className="h-28 rounded-md" />
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="container mx-auto max-w-3xl px-3 sm:px-5 lg:px-8 py-7">
        <EmptyState
          icon={<LifeBuoy />}
          title={L("التذكرة غير موجودة", "Ticket not found")}
          description={L(
            "ربما تم حذف هذه التذكرة أو لا تملك صلاحية الوصول إليها.",
            "This ticket may have been removed or you don't have access to it."
          )}
          action={
            <Button asChild>
              <Link href="/support">{L("العودة للتذاكر", "Back to tickets")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const currentStatus: SupportStatus = status ?? ticket.status;
  const cfg = statusConfig[currentStatus];
  const StatusIcon = cfg.icon;
  const isClosed = currentStatus === "CLOSED" || currentStatus === "RESOLVED";
  // The API refuses replies only on CLOSED tickets; a resolved one can be reopened by replying.
  const canReply = currentStatus !== "CLOSED";
  const trimmed = reply.trim();
  const tooLong = trimmed.length > MESSAGE_MAX_LENGTH;
  const canSend = (trimmed.length > 0 || photos.length > 0) && !tooLong && !sending;

  const addPhotos = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    setSendError(null);
    const room = MAX_REPLY_PHOTOS - photos.length;
    const next: ReplyPhoto[] = [];
    for (const file of files) {
      if (!PHOTO_TYPES.includes(file.type)) {
        setSendError(L("هذا الملف ليس صورة مدعومة. استخدم PNG أو JPG أو WebP.", "This file is not a supported image. Use PNG, JPG or WebP."));
        continue;
      }
      if (file.size > PHOTO_MAX_BYTES) {
        setSendError(L("الصورة أكبر من 5 ميجا. صغّرها وجرّب مجددًا.", "The photo is larger than 5 MB. Make it smaller and try again."));
        continue;
      }
      if (next.length >= room) {
        setSendError(L(`يمكنك إرفاق ${MAX_REPLY_PHOTOS} صور كحد أقصى`, `You can attach up to ${MAX_REPLY_PHOTOS} photos`));
        break;
      }
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    if (next.length) setPhotos((prev) => [...prev, ...next]);
  };

  const removePhoto = (index: number) =>
    setPhotos((prev) => {
      const gone = prev[index];
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((_, i) => i !== index);
    });

  const sendReply = async () => {
    if (!canSend) return;
    setSending(true);
    setSendError(null);
    let urls: string[] = [];
    try {
      urls = await Promise.all(
        photos.map(async (p) => {
          const result = await apiClient.uploadImage(p.file);
          const url = typeof result === "string" ? result : result?.url;
          if (!url) throw new Error("upload returned no url");
          return url as string;
        }),
      );
    } catch {
      setSendError(L("تعذّر رفع الصور. حاول مجددًا.", "Could not upload the photos. Please try again."));
      setSending(false);
      return;
    }
    try {
      const saved: SupportTicketMessage = await apiClient.addTicketMessage(ticket.id, trimmed, urls);
      setMessages((prev) => [...(prev ?? []), { ...saved, isMine: true }]);
      setReply("");
      photos.forEach((p) => URL.revokeObjectURL(p.preview));
      setPhotos([]);
      toast.success(L("تم إرسال ردك", "Your reply was sent"));
    } catch (err) {
      const e = err as { response?: { status?: number; data?: { message?: unknown } } };
      const msg = String(e?.response?.data?.message ?? "");
      if (e?.response?.status === 400 && /closed/i.test(msg)) {
        setStatus("CLOSED");
        return;
      }
      setSendError(L("تعذّر إرسال الرد. تحقق من اتصالك وحاول مجددًا.", "Couldn't send your reply. Check your connection and try again."));
    } finally {
      setSending(false);
    }
  };
  const wa = whatsappHref(
    config.contact.whatsapp,
    L(
      `بخصوص تذكرة الدعم #${ticket.id.slice(0, 8)}: `,
      `About support ticket #${ticket.id.slice(0, 8)}: `
    )
  );
  const userInitial = (user.name || user.email || "U").trim().charAt(0).toUpperCase();
  const attachments: string[] = ticket.attachments
    ? (() => {
        try {
          return JSON.parse(ticket.attachments);
        } catch {
          return [];
        }
      })()
    : [];

  const fmtTime = (d: string) =>
    new Date(d).toLocaleString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-3xl px-3 sm:px-5 lg:px-8 py-8 lg:py-16">
        <div className="space-y-4">
          {/* Back */}
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="-ms-2 text-muted-foreground"
          >
            <Link href="/support">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {L("العودة للتذاكر", "Back to tickets")}
            </Link>
          </Button>

          {/* Conversation header card */}
          <Card>
            <CardContent className="p-5 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
                    {L("تذكرة", "Ticket")} #{ticket.id.slice(0, 8)}
                  </p>
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    {ticket.title}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-muted-foreground">
                    {ticket.category && (
                      <span className="inline-flex items-center gap-1.5">
                        <Tag className="size-3.5" />
                        {ticket.category}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="size-3.5" />
                      {fmtTime(ticket.createdAt)}
                    </span>
                  </div>
                </div>
                <Badge variant={cfg.variant} className="shrink-0 self-start">
                  <StatusIcon className="size-3.5" />
                  {L(cfg.ar, cfg.en)}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Conversation thread */}
          <div className="space-y-5">
            {/* User opening message — aligned to the start (sender) */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="flex items-start gap-3"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {userInitial}
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="text-sm font-semibold">
                    {user.name || L("أنت", "You")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {fmtTime(ticket.createdAt)}
                  </span>
                </div>
                <div className="rounded-lg rounded-ss-none border border-border bg-card p-4 shadow-xs">
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {ticket.message}
                  </p>
                  {attachments.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-border pt-4">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Paperclip className="size-3.5" />
                        {L("المرفقات", "Attachments")}
                      </p>
                      <PhotoThumbs
                        urls={attachments}
                        label={L("المرفقات", "Attachments")}
                        openLabel={(n) => L(`افتح المرفق ${n}`, `Open attachment ${n}`)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </motion.div>

            {/* Agent / system status note — aligned to the end (support side) */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06, duration: 0.4, ease: "easeOut" }}
              className="flex items-start gap-3"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <Headset className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="text-sm font-semibold">
                    {L("فريق الدعم", "Support team")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {fmtTime(ticket.updatedAt)}
                  </span>
                </div>
                <div className="rounded-lg rounded-ss-none border border-border bg-accent/40 p-4">
                  <p className="text-sm leading-relaxed text-foreground">
                    {isClosed
                      ? L(
                          "تم إغلاق هذه التذكرة. إذا كنت بحاجة لمزيد من المساعدة، يمكنك فتح تذكرة جديدة.",
                          "This ticket has been closed. If you need further help, you can open a new ticket."
                        )
                      : L(
                          "استلمنا طلبك وفريقنا يعمل عليه. سنوافيك بالتحديثات هنا في أقرب وقت.",
                          "We've received your request and our team is on it. We'll post updates here shortly."
                        )}
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Replies, oldest first */}
            {messages === null ? (
              <div className="space-y-3" aria-busy="true">
                <Skeleton className="h-16 w-3/5 rounded-md" />
                <Skeleton className="h-12 w-2/5 rounded-md" />
              </div>
            ) : (
              messages.map((m) => {
                const fromSupport = m.authorRole === "ADMIN";
                return (
                  <div key={m.id} className="flex items-start gap-3">
                    {fromSupport ? (
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <Headset className="size-4" />
                      </div>
                    ) : (
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                        {userInitial}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex items-center gap-2">
                        <span className="text-sm font-semibold">
                          {m.isMine
                            ? user.name || L("أنت", "You")
                            : fromSupport
                              ? L("فريق الدعم", "Support team")
                              : m.authorName || L("فريق الدعم", "Support team")}
                        </span>
                        <span className="text-xs text-muted-foreground">{fmtTime(m.createdAt)}</span>
                      </div>
                      <div
                        className={
                          fromSupport
                            ? "space-y-3 rounded-lg rounded-ss-none border border-border bg-accent/40 p-4"
                            : "space-y-3 rounded-lg rounded-ss-none border border-border bg-card p-4 shadow-xs"
                        }
                      >
                        {m.body ? <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p> : null}
                        <PhotoThumbs
                          urls={m.attachments ?? []}
                          label={L("الصور المرفقة", "Attached photos")}
                          openLabel={(n) => L(`افتح الصورة ${n}`, `Open photo ${n}`)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {messagesError ? (
              <div role="alert" className="flex flex-wrap items-center justify-center gap-2 text-sm text-destructive">
                <span>{L("تعذّر تحميل الردود.", "Couldn't load the replies.")}</span>
                <Button variant="ghost" size="sm" onClick={() => void loadMessages()}>
                  <RotateCcw className="size-4" />
                  {L("إعادة المحاولة", "Retry")}
                </Button>
              </div>
            ) : null}
          </div>

          {/* Composer */}
          <Card className="overflow-hidden">
            <CardContent className="p-4 sm:p-5">
              {!canReply ? (
                <div className="flex flex-col items-center gap-3 py-6 text-center sm:flex-row sm:justify-between sm:py-2 sm:text-start">
                  <p className="text-sm text-muted-foreground">
                    {L(
                      "هذه المحادثة مغلقة ولا يمكن إضافة ردود جديدة.",
                      "This conversation is closed — no new replies can be added."
                    )}
                  </p>
                  <Button variant="electric" asChild className="shrink-0">
                    <Link href="/support/new">
                      <MessageSquare className="size-4" />
                      {L("تذكرة جديدة", "New ticket")}
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <Textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        void sendReply();
                      }
                    }}
                    placeholder={L("اكتب ردك هنا…", "Write your reply…")}
                    aria-label={L("نص الرد", "Reply")}
                    aria-invalid={tooLong}
                    rows={3}
                    disabled={sending}
                  />
                  <input
                    ref={fileInput}
                    type="file"
                    accept={PHOTO_TYPES.join(",")}
                    multiple
                    className="sr-only"
                    onChange={addPhotos}
                    disabled={sending}
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                  {photos.length ? (
                    <ul className="flex flex-wrap gap-2" aria-label={L("صور الرد", "Reply photos")}>
                      {photos.map((p, i) => (
                        <li key={p.preview} className="relative size-16 overflow-hidden rounded-md border border-border bg-card">
                          {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview */}
                          <img src={p.preview} alt="" className="size-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removePhoto(i)}
                            disabled={sending}
                            aria-label={L(`احذف الصورة ${i + 1}`, `Remove photo ${i + 1}`)}
                            className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <X className="size-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {sendError ? (
                    <p role="alert" className="text-sm font-medium text-destructive">
                      {sendError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        <MessageCircle className="size-4" />
                        {L("أو تواصل معنا على واتساب", "Or message us on WhatsApp")}
                      </a>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => fileInput.current?.click()}
                        disabled={sending || photos.length >= MAX_REPLY_PHOTOS}
                        aria-label={L("أرفق صورة", "Attach photo")}
                        className="min-h-11"
                      >
                        <ImagePlus className="size-4" />
                        <span className="tabular-nums">{photos.length}/{MAX_REPLY_PHOTOS}</span>
                      </Button>
                      <Button variant="electric" onClick={() => void sendReply()} disabled={!canSend} className="min-h-11">
                        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4 rtl:-scale-x-100" />}
                        {L("إرسال", "Send")}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
