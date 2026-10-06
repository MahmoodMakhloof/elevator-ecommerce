"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Stat } from "@/components/ui/stat";
import { PageContainer } from "@/components/layout/PageContainer";
import { TicketStatusBadge } from "@/components/support/TicketStatusBadge";
import { ticketCategoryLabel } from "@/components/support/ticket-categories";
import {
  Plus,
  MessageSquare,
  Clock,
  CheckCircle,
  ArrowUpRight,
  Inbox,
} from "lucide-react";

export default function SupportPage() {
  // Waits for the session check before deciding (a direct load used to see
  // no user yet and bounce signed-in customers to /login).
  const { ready } = useRequireAuth();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchTickets = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getTickets();
      setTickets(data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!ready) return;
    fetchTickets();
  }, [ready]);

  if (!ready) return null;

  const openCount = tickets.filter(
    (tk) => tk.status === "OPEN" || tk.status === "PENDING"
  ).length;
  const resolvedCount = tickets.filter((tk) => tk.status === "RESOLVED").length;

  return (
    <PageContainer>
      <div className="mx-auto max-w-5xl">
        <PageHeader
          title={L("تذاكر الدعم", "My tickets")}
          description={L(
            "تابع طلبات الدعم الخاصة بك وتواصل مع فريقنا.",
            "Track your support requests and stay in touch with our team."
          )}
          actions={
            <Button variant="electric" size="lg" asChild className="w-full sm:w-auto">
              <Link href="/support/new">
                <Plus className="size-5" />
                {L("تذكرة جديدة", "New ticket")}
              </Link>
            </Button>
          }
        />

        {/* Stat band — only once data is present */}
        {!loading && !error && tickets.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="mb-8 grid gap-4 sm:grid-cols-3"
          >
            <Stat
              label={L("إجمالي التذاكر", "Total tickets")}
              value={tickets.length}
              icon={<Inbox />}
            />
            <Stat
              label={L("قيد المتابعة", "In progress")}
              value={openCount}
              icon={<Clock />}
            />
            <Stat
              label={L("تم حلها", "Resolved")}
              value={resolvedCount}
              icon={<CheckCircle />}
            />
          </motion.div>
        )}

        {/* Content */}
        {loading ? (
          <div className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-md" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title={L("حدث خطأ", "Something went wrong")}
            description={L(
              "تعذّر تحميل تذاكر الدعم.",
              "We couldn't load your support tickets."
            )}
            onRetry={fetchTickets}
          />
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={<MessageSquare />}
            title={L("لا توجد تذاكر بعد", "No tickets yet")}
            description={L(
              "أنشئ أول تذكرة دعم للحصول على مساعدة من فريقنا.",
              "Create your first support ticket to get help from our team."
            )}
            action={
              <Button size="lg" asChild>
                <Link href="/support/new">
                  <Plus className="size-5" />
                  {L("إنشاء تذكرة", "Create ticket")}
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4">
            {tickets.map((ticket, i) => {
              return (
                <motion.div
                  key={ticket.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: Math.min(i * 0.04, 0.24),
                    duration: 0.4,
                    ease: "easeOut",
                  }}
                >
                  <Link
                    href={`/support/${ticket.id}`}
                    className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Card className="hover-lift">
                      <CardContent className="p-5 md:p-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                              <h2 dir="auto" className="min-w-0 break-words text-body font-semibold text-foreground transition-colors group-hover:text-primary">
                                {ticket.title}
                              </h2>
                              <TicketStatusBadge status={ticket.status} />
                            </div>
                            <p dir="auto" className="line-clamp-2 break-words text-small leading-relaxed text-muted-foreground">
                              {ticket.message}
                            </p>
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-caption text-muted-foreground">
                              {ticket.category && (
                                <span className="rounded bg-muted px-2 py-1 font-medium">
                                  {ticketCategoryLabel(ticket.category, locale)}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="size-3.5" />
                                {L("آخر تحديث", "Updated")}{" "}
                                {new Date(ticket.updatedAt).toLocaleDateString(
                                  locale === "ar" ? "ar-EG" : "en-US"
                                )}
                              </span>
                            </div>
                          </div>
                          <ArrowUpRight className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary rtl:-scale-x-100" />
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
