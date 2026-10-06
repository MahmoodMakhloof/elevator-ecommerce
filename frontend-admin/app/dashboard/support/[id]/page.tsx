"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, MessageSquare, MessagesSquare, Send, Ticket, User } from "lucide-react";
import { toast } from "react-hot-toast";

import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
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
  createdAt: string;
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
    if (!body) {
      toast.error("اكتب نص الرد أولًا");
      return;
    }
    setSending(true);
    try {
      await apiClient.addSupportTicketMessage(id, body);
      setReply("");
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
                  <SelectTrigger className="h-9 w-[150px]" aria-label="تحديث حالة التذكرة">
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
                    <p className="whitespace-pre-wrap text-sm">{m.body}</p>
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
              <div className="flex justify-end">
                <Button variant="electric" onClick={handleSendReply} disabled={sending || !reply.trim()}>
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
