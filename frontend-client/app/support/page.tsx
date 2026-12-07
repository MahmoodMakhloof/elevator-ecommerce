"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket, SupportStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Stat } from "@/components/ui/stat";
import {
  Plus,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
  LifeBuoy,
  ArrowUpRight,
  Inbox,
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
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl px-3 sm:px-5 lg:px-8 py-8 lg:py-16">
        <PageHeader
          breadcrumb={
            <Badge variant="outline">
              <LifeBuoy className="size-3.5" />
              {L("الدعم", "Support")}
            </Badge>
          }
          title={L("تذاكر الدعم", "My tickets")}
          description={L(
            "تابع طلبات الدعم الخاصة بك وتواصل مع فريقنا.",
            "Track your support requests and stay in touch with our team."
          )}
          actions={
            <Button variant="electric" size="lg" asChild>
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
            className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3"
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
          <div className="grid grid-cols-1 gap-4">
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
              <Button variant="electric" size="lg" asChild>
                <Link href="/support/new">
                  <Plus className="size-5" />
                  {L("إنشاء تذكرة", "Create ticket")}
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {tickets.map((ticket, i) => {
              const cfg = statusConfig[ticket.status];
              const StatusIcon = cfg.icon;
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
                  <Link href={`/support/${ticket.id}`} className="group block">
                    <Card className="hover-lift">
                      <CardContent className="p-5 sm:p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-3">
                              <h3 className="truncate text-base font-semibold tracking-tight transition-colors group-hover:text-primary">
                                {ticket.title}
                              </h3>
                              <Badge variant={cfg.variant}>
                                <StatusIcon className="size-3" />
                                {L(cfg.ar, cfg.en)}
                              </Badge>
                            </div>
                            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                              {ticket.message}
                            </p>
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                              {ticket.category && (
                                <span className="rounded-md bg-muted px-2 py-1 font-medium">
                                  {ticket.category}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="size-3.5" />
                                {L("آخر تحديث", "Updated")}{" "}
                                {new Date(ticket.updatedAt).toLocaleDateString(
                                  locale === "ar" ? "ar-EG-u-nu-latn" : "en-US"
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
    </div>
  );
}
