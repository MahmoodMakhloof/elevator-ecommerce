"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket, SupportStatus } from "@/lib/types";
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
} from "lucide-react";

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

  const cfg = statusConfig[ticket.status];
  const StatusIcon = cfg.icon;
  const isClosed = ticket.status === "CLOSED" || ticket.status === "RESOLVED";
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
    new Date(d).toLocaleString(locale === "ar" ? "ar-EG" : "en-US", {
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
                      <div className="flex flex-wrap gap-2">
                        {attachments.map((url, idx) => (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-accent"
                          >
                            <Paperclip className="size-3.5" />
                            {L("مرفق", "Attachment")} {idx + 1}
                          </a>
                        ))}
                      </div>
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
          </div>

          {/* Composer */}
          <Card className="overflow-hidden">
            <CardContent className="p-4 sm:p-5">
              {isClosed ? (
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
                /* No reply endpoint exists yet, so follow-ups go through
                   WhatsApp instead of a composer that sent nothing. */
                <div className="flex flex-col items-center gap-3 py-6 text-center sm:flex-row sm:justify-between sm:py-2 sm:text-start">
                  <p className="text-sm text-muted-foreground">
                    {wa
                      ? L(
                          "للرد على التذكرة تواصل معنا على واتساب وهنتابع معك",
                          "To reply on this ticket, message us on WhatsApp and we'll follow up"
                        )
                      : L(
                          "للمتابعة على التذكرة افتح تذكرة جديدة وهنتابع معك",
                          "To follow up on this ticket, open a new ticket and we'll pick it up"
                        )}
                  </p>
                  <Button variant="electric" asChild className="shrink-0">
                    {wa ? (
                      <a href={wa} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="size-4" />
                        {L("تواصل معنا على واتساب", "Message us on WhatsApp")}
                      </a>
                    ) : (
                      <Link href="/support/new">
                        <MessageSquare className="size-4" />
                        {L("تذكرة جديدة", "New ticket")}
                      </Link>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
