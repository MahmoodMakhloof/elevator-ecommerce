"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ImagePlus, Link2, Loader2, MessageSquare, MessagesSquare, Send, Ticket, User, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { fullImageUrl } from "@/lib/content";
import { cn } from "@/lib/utils";
import { TICKET_REF_AR, ticketRefHref } from "@/lib/seller-ops";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DateText,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components/admin";

interface SupportTicket {
  id: string;
  title: string;
  message: string;
  status: string;
  /** JSON string of photo URLs sent with the ticket. */
  attachments?: string | null;
  /** What the ticket is about (opened from that page): ORDER | PART_REQUEST | JOB | TENDER | CABIN_ORDER. */
  refType?: string | null;
  refId?: string | null;
  user: {
    id: string;
    name: string;
    email: string;
  };
  createdAt: string;
}

interface TicketMessage {
  id: string;
  authorRole: string;
  authorName: string | null;
  isMine: boolean;
  body: string;
  attachments?: string[];
  createdAt: string;
}

/** Same limits as POST /upload/image and the reply endpoint. */
const MAX_REPLY_PHOTOS = 4;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function parseTicketAttachments(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((u): u is string => typeof u === "string" && !!u) : [];
  } catch {
    return [];
  }
}

/** Photo thumbnails; each opens the full image in a new tab. */
function AttachmentThumbs({ urls }: { urls: string[] }) {
  if (!urls.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label="الصور المرفقة">
      {urls.map((url, i) => {
        const src = fullImageUrl(url) ?? url;
        return (
          <li key={`${url}-${i}`}>
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`افتح الصورة ${i + 1}`}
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

interface ReplyPhoto {
  file: File;
  preview: string;
}

type ApiError = { response?: { data?: { message?: unknown }; status?: number }; message?: string };

const STATUS_OPTIONS = [
  { value: "OPEN", label: "مفتوحة" },
  { value: "PENDING", label: "قيد الانتظار" },
  { value: "RESOLVED", label: "تم الحل" },
  { value: "CLOSED", label: "مغلقة" },
];

export default function TicketDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [photos, setPhotos] = useState<ReplyPhoto[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const photosRef = useRef<ReplyPhoto[]>([]);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const addPhotos = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    const room = MAX_REPLY_PHOTOS - photos.length;
    const next: ReplyPhoto[] = [];
    for (const file of files) {
      if (!PHOTO_TYPES.includes(file.type)) {
        toast.error("الملف ليس صورة مدعومة. استخدم PNG أو JPG أو WebP.");
        continue;
      }
      if (file.size > PHOTO_MAX_BYTES) {
        toast.error("الصورة أكبر من 5 ميجا.");
        continue;
      }
      if (next.length >= room) {
        toast.error(`يمكن إرفاق ${MAX_REPLY_PHOTOS} صور كحد أقصى`);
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

  const {
    data: ticket,
    error,
    loading,
    reload: loadTicket,
  } = useAsync<SupportTicket>(() => apiClient.getSupportTicket(id), [id]);

  useEffect(() => {
    if (error) toast.error("تعذّر تحميل تفاصيل التذكرة");
  }, [error]);

  const loadMessages = async () => {
    try {
      const data = await apiClient.getSupportTicketMessages(id);
      setMessages(Array.isArray(data) ? data : []);
    } catch (e) {
      const err = e as ApiError;
      toast.error(arabicErrorMessage(err?.response?.data?.message, err?.response?.status));
    }
  };

  useEffect(() => {
    if (id) void loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleSendReply = async () => {
    const body = reply.trim();
    if (!body && photos.length === 0) {
      toast.error("اكتب نص الرد أو أرفق صورة أولًا");
      return;
    }
    setSending(true);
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
      toast.error("تعذّر رفع الصور. حاول مجددًا.");
      setSending(false);
      return;
    }
    try {
      await apiClient.addSupportTicketMessage(id, body, urls);
      setReply("");
      photos.forEach((p) => URL.revokeObjectURL(p.preview));
      setPhotos([]);
      toast.success("تم إرسال الرد وإشعار صاحب التذكرة");
      await loadMessages();
    } catch (e) {
      const err = e as ApiError;
      toast.error(arabicErrorMessage(err?.response?.data?.message, err?.response?.status));
    } finally {
      setSending(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!ticket) return;
    try {
      await apiClient.updateTicketStatus(ticket.id, newStatus);
      toast.success("تم تحديث حالة التذكرة بنجاح");
      void loadTicket();
    } catch (e) {
      const err = e as ApiError;
      toast.error(
        `تعذّر تحديث التذكرة: ${arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status)}`,
      );
    }
  };

  if (loading && !ticket) {
    return (
      <div>
        <PageHeader title="تفاصيل تذكرة الدعم" backHref="/dashboard/support" backLabel="الدعم" />
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div>
        <PageHeader title="تفاصيل تذكرة الدعم" backHref="/dashboard/support" backLabel="الدعم" />
        <ErrorState error={error} title="تعذّر تحميل التذكرة" onRetry={loadTicket} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-0 md:mb-0"
        title={ticket.title}
        description="تفاصيل تذكرة الدعم"
        backHref="/dashboard/support"
        backLabel="الدعم"
        meta={<StatusBadge status={ticket.status} />}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="بيانات التذكرة" icon={<Ticket />}>
          <InfoList>
            <InfoRow
              label="الحالة"
              value={
                <Select value={ticket.status} onValueChange={(v) => void handleStatusUpdate(v)}>
                  <SelectTrigger className="h-10 w-[150px]" aria-label="تحديث حالة التذكرة">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
            <InfoRow label="تاريخ الإنشاء" value={<DateText value={ticket.createdAt} withTime />} />
            {ticket.refType && ticket.refId && (
              <InfoRow
                label="بخصوص"
                value={
                  ticketRefHref(ticket.refType, ticket.refId) ? (
                    <Link href={ticketRefHref(ticket.refType, ticket.refId)!} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                      <Link2 className="size-4" aria-hidden="true" />
                      {TICKET_REF_AR[ticket.refType] ?? ticket.refType}
                      <bdi dir="ltr" className="font-mono text-xs text-muted-foreground">#{ticket.refId.slice(0, 8)}</bdi>
                    </Link>
                  ) : (
                    <span>
                      {TICKET_REF_AR[ticket.refType] ?? ticket.refType} <bdi dir="ltr" className="font-mono text-xs">{ticket.refId}</bdi>
                    </span>
                  )
                }
              />
            )}
          </InfoList>
        </Section>

        <Section title="بيانات العميل" icon={<User />}>
          <InfoList>
            <InfoRow label="الاسم" value={ticket.user.name} />
            <InfoRow label="البريد الإلكتروني" value={ticket.user.email} ltr copyable />
          </InfoList>
        </Section>
      </div>

      <Section title="الرسالة" icon={<MessageSquare />}>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{ticket.message}</p>
        <AttachmentThumbs urls={parseTicketAttachments(ticket.attachments)} />
      </Section>

      <Section title="المحادثة" icon={<MessagesSquare />}>
        <div className="flex flex-col gap-4">
          {messages.length === 0 ? (
            <EmptyState compact icon={<MessagesSquare />} title="لا توجد ردود بعد." />
          ) : (
            <ul className="flex flex-col gap-3">
              {messages.map((m) => {
                const fromAdmin = m.authorRole === "ADMIN";
                return (
                  <li
                    key={m.id}
                    className={cn(
                      "rounded-md border p-3",
                      fromAdmin ? "ms-8 border-primary/30 bg-accent" : "me-8 border-border bg-muted",
                    )}
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {m.authorName || arabicLabel(m.authorRole)}
                        {fromAdmin ? " (الدعم)" : ` (${arabicLabel(m.authorRole)})`}
                      </span>
                      <DateText value={m.createdAt} withTime />
                    </div>
                    {m.body ? <p className="whitespace-pre-wrap text-sm">{m.body}</p> : null}
                    <AttachmentThumbs urls={m.attachments ?? []} />
                  </li>
                );
              })}
            </ul>
          )}

          {ticket.status === "CLOSED" ? (
            <p className="text-sm text-muted-foreground">التذكرة مغلقة. غيّر حالتها للرد عليها.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <Textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="اكتب ردك على صاحب التذكرة..."
                aria-label="نص الرد"
                maxLength={5000}
                rows={4}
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
                <ul className="flex flex-wrap gap-2" aria-label="صور الرد">
                  {photos.map((p, i) => (
                    <li key={p.preview} className="relative size-16 overflow-hidden rounded-md border border-border bg-card">
                      {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview */}
                      <img src={p.preview} alt="" className="size-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(i)}
                        disabled={sending}
                        aria-label={`احذف الصورة ${i + 1}`}
                        className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInput.current?.click()}
                  disabled={sending || photos.length >= MAX_REPLY_PHOTOS}
                >
                  <ImagePlus aria-hidden="true" />
                  {`إرفاق صورة (${photos.length}/${MAX_REPLY_PHOTOS})`}
                </Button>
                <Button
                  variant="electric"
                  onClick={handleSendReply}
                  disabled={sending || (!reply.trim() && photos.length === 0)}
                >
                  {sending ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="rtl:rotate-180" aria-hidden="true" />
                  )}
                  إرسال الرد
                </Button>
              </div>
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}
