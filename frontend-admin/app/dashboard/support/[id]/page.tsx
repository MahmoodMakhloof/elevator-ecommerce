"use client";

import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, ArrowLeft, Send } from "lucide-react";
import { toast } from "react-hot-toast";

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

export default function TicketDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (id) {
      loadTicket();
      loadMessages();
    }
  }, [id]);

  const loadMessages = async () => {
    try {
      const data = await apiClient.getSupportTicketMessages(id);
      setMessages(Array.isArray(data) ? data : []);
    } catch (error: any) {
      toast.error(arabicErrorMessage(error?.response?.data?.message, error?.response?.status));
    }
  };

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
    } catch (error: any) {
      toast.error(arabicErrorMessage(error?.response?.data?.message, error?.response?.status));
    } finally {
      setSending(false);
    }
  };

  const loadTicket = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getSupportTicket(id);
      setTicket(data);
    } catch (error) {
      console.error("Error loading ticket:", error);
      toast.error("تعذر تحميل تفاصيل التذكرة");
      router.push("/dashboard/support");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!ticket) return;
    try {
      await apiClient.updateTicketStatus(ticket.id, newStatus);
      toast.success("تم تحديث حالة التذكرة بنجاح");
      loadTicket();
    } catch (error: any) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "تعذر تحديث التذكرة";
      toast.error(message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">التذكرة غير موجودة</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/support">العودة إلى التذاكر</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/support">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {ticket.title}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            تفاصيل تذكرة الدعم
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>بيانات التذكرة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">الحالة</p>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="secondary">{arabicLabel(ticket.status)}</Badge>
                <Select
                  value={ticket.status}
                  onValueChange={handleStatusUpdate}
                >
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OPEN">مفتوحة</SelectItem>
                    <SelectItem value="PENDING">قيد الانتظار</SelectItem>
                    <SelectItem value="RESOLVED">تم الحل</SelectItem>
                    <SelectItem value="CLOSED">مغلقة</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">تاريخ الإنشاء</p>
              <p className="font-medium">
                {new Date(ticket.createdAt).toLocaleString("ar-EG")}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>بيانات العميل</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">الاسم</p>
              <p className="font-medium">{ticket.user.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
              <p className="font-medium">{ticket.user.email}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>الرسالة</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-wrap">{ticket.message}</p>
        </CardContent>
      </Card>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>المحادثة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground">لا توجد ردود بعد.</p>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => {
                const fromAdmin = m.authorRole === "ADMIN";
                return (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3 ${fromAdmin ? "bg-primary/5 border-primary/30 ms-8" : "bg-muted/40 me-8"}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground mb-1">
                      <span className="font-medium text-foreground">
                        {m.authorName || arabicLabel(m.authorRole)}
                        {fromAdmin ? " (الدعم)" : ` (${arabicLabel(m.authorRole)})`}
                      </span>
                      <span>{new Date(m.createdAt).toLocaleString("ar-EG")}</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{m.body}</p>
                  </div>
                );
              })}
            </div>
          )}

          {ticket.status === "CLOSED" ? (
            <p className="text-sm text-muted-foreground">التذكرة مغلقة. غيّر حالتها للرد عليها.</p>
          ) : (
            <div className="space-y-2">
              <Textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="اكتب ردك على صاحب التذكرة..."
                maxLength={5000}
                rows={4}
              />
              <div className="flex justify-end">
                <Button onClick={handleSendReply} disabled={sending || !reply.trim()}>
                  {sending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Send className="me-2 h-4 w-4 rtl:rotate-180" />}
                  إرسال الرد
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
