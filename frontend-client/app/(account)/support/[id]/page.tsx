"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { PageContainer } from "@/components/layout/PageContainer";
import { TicketStatusBadge } from "@/components/support/TicketStatusBadge";
import { ticketCategoryLabel } from "@/components/support/ticket-categories";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";
import {
  ArrowRight,
  MessageSquare,
  Tag,
  CalendarDays,
  Paperclip,
  LifeBuoy,
  MessageCircle,
  Headset,
} from "lucide-react";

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
      <PageContainer>
        <div className="mx-auto max-w-3xl space-y-6" aria-busy="true">
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-48" />
          </div>
          <Skeleton className="ms-auto h-32 w-4/5 rounded-lg" />
          <Skeleton className="h-24 w-4/5 rounded-lg" />
          <Skeleton className="h-28 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  if (!ticket) {
    return (
      <PageContainer>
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
      </PageContainer>
    );
  }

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

  const backLink = (
    <Link
      href="/support"
      className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowRight className="size-4 ltr:rotate-180" />
      {L("العودة للتذاكر", "Back to tickets")}
    </Link>
  );

  return (
    <PageContainer>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          size="detail"
          breadcrumb={backLink}
          title={<span dir="auto" className="break-words">{ticket.title}</span>}
          description={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-small">
              <span>
                {L("تذكرة", "Ticket")}{" "}
                <span dir="ltr" className="font-mono tabular-nums">
                  #{ticket.id.slice(0, 8)}
                </span>
              </span>
              {ticket.category && (
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="size-3.5" aria-hidden />
                  {ticketCategoryLabel(ticket.category, locale)}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" aria-hidden />
                {fmtTime(ticket.createdAt)}
              </span>
            </span>
          }
          actions={<TicketStatusBadge status={ticket.status} />}
        />

        {/* Conversation thread — the customer's messages sit at the end on a
            tonal accent surface; Montra's sit at the start on a card surface
            with the headset avatar and team name, so authorship never relies
            on colour alone. */}
        <ol
          className="space-y-5"
          aria-label={L("المحادثة", "Conversation")}
        >
          {/* Customer opening message — end-aligned */}
          <motion.li
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="flex flex-row-reverse items-start gap-3"
          >
            <div
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-small font-semibold text-primary-foreground"
              aria-hidden
            >
              {userInitial}
            </div>
            <div className="flex min-w-0 max-w-[85%] flex-col items-end sm:max-w-[80%]">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-end gap-x-2">
                <span className="text-small font-semibold text-foreground">
                  {user.name || L("أنت", "You")}
                </span>
                <span className="text-caption text-muted-foreground">
                  {fmtTime(ticket.createdAt)}
                </span>
              </div>
              <div className="w-full rounded-lg rounded-se-none border border-primary/20 bg-accent p-4 text-accent-foreground">
                <p dir="auto" className="whitespace-pre-wrap break-words text-body leading-relaxed">
                  {ticket.message}
                </p>
                {attachments.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-border pt-4">
                    <p className="flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
                      <Paperclip className="size-3.5" aria-hidden />
                      {L("المرفقات", "Attachments")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-1.5 rounded border border-border bg-card px-3 text-small font-medium text-primary transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Paperclip className="size-3.5" aria-hidden />
                          {L("مرفق", "Attachment")} {idx + 1}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.li>

          {/* Support team status note — start-aligned */}
          <motion.li
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06, duration: 0.4, ease: "easeOut" }}
            className="flex items-start gap-3"
          >
            <div
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy text-navy-foreground ring-1 ring-border"
              aria-hidden
            >
              <Headset className="size-4" />
            </div>
            <div className="flex min-w-0 max-w-[85%] flex-col items-start sm:max-w-[80%]">
              <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
                <span className="text-small font-semibold text-foreground">
                  {L("فريق الدعم", "Support team")}
                </span>
                <span className="text-caption text-muted-foreground">
                  {fmtTime(ticket.updatedAt)}
                </span>
              </div>
              <div className="w-full rounded-lg rounded-ss-none border border-border bg-card p-4 shadow-xs">
                <p className="text-body leading-relaxed text-card-foreground">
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
          </motion.li>
        </ol>

        {/* Composer */}
        {isClosed ? (
          <>
            <Card className="mt-6">
              <CardContent className="flex flex-col items-center gap-3 p-5 text-center md:flex-row md:justify-between md:p-6 md:text-start">
                <p className="text-small text-muted-foreground">
                  {L(
                    "هذه المحادثة مغلقة ولا يمكن إضافة ردود جديدة.",
                    "This conversation is closed — no new replies can be added."
                  )}
                </p>
                <Button
                  variant="electric"
                  size="lg"
                  asChild
                  className="hidden shrink-0 md:inline-flex"
                >
                  <Link href="/support/new">
                    <MessageSquare className="size-4" />
                    {L("تذكرة جديدة", "New ticket")}
                  </Link>
                </Button>
              </CardContent>
            </Card>
            <StickyActionBar>
              <Button variant="electric" size="touch" asChild>
                <Link href="/support/new">
                  <MessageSquare className="size-4" />
                  {L("تذكرة جديدة", "New ticket")}
                </Link>
              </Button>
            </StickyActionBar>
          </>
        ) : (
          /* No reply endpoint exists yet, so follow-ups go through WhatsApp
             (same link builder as the home hero) instead of a dead composer. */
          <Card className="mt-6">
            <CardContent className="flex flex-col items-stretch gap-3 p-5 md:flex-row md:items-center md:justify-between md:p-6">
              <p className="text-small text-muted-foreground">
                {wa
                  ? L(
                      "للرد على التذكرة كلّمنا على واتساب وهنتابع معاك",
                      "To reply on this ticket, message us on WhatsApp and we'll follow up"
                    )
                  : L(
                      "للرد على التذكرة تواصل معانا من صفحة المساعدة وهنتابع معاك",
                      "To reply on this ticket, reach us from the help page and we'll follow up"
                    )}
              </p>
              <Button variant="outline" size="touch" asChild className="w-full shrink-0 md:w-auto">
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-5" aria-hidden />
                    {L("كلّمنا على واتساب", "Message us on WhatsApp")}
                  </a>
                ) : (
                  <Link href="/help">
                    <LifeBuoy className="size-5" aria-hidden />
                    {L("صفحة المساعدة", "Help page")}
                  </Link>
                )}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
