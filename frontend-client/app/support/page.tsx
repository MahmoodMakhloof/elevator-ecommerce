"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket, SupportStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
  LifeBuoy,
  AlertCircle,
  ArrowUpRight,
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
  const router = useRouter();
  const { user } = useAuthStore();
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
    if (!user) {
      router.push("/login?redirect=/support");
      return;
    }
    fetchTickets();
  }, [user, router]);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <Badge variant="outline">
                <LifeBuoy className="size-3.5" />
                {L("الدعم", "Support")}
              </Badge>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                {L("تذاكر الدعم", "My tickets")}
              </h1>
              <p className="max-w-xl text-muted-foreground leading-relaxed">
                {L(
                  "تابع طلبات الدعم الخاصة بك وتواصل مع فريقنا.",
                  "Track your support requests and stay in touch with our team."
                )}
              </p>
            </div>
            <Button size="lg" asChild className="shrink-0">
              <Link href="/support/new">
                <Plus className="size-5" />
                {L("تذكرة جديدة", "New ticket")}
              </Link>
            </Button>
          </div>

          {/* Content */}
          {loading ? (
            <div className="grid gap-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-border bg-destructive-soft p-8 text-center">
              <AlertCircle className="mx-auto size-8 text-destructive" />
              <h3 className="mt-4 text-lg font-semibold">
                {L("حدث خطأ", "Something went wrong")}
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {L(
                  "تعذّر تحميل تذاكر الدعم.",
                  "We couldn't load your support tickets."
                )}
              </p>
              <Button variant="outline" className="mt-5" onClick={fetchTickets}>
                {L("إعادة المحاولة", "Try again")}
              </Button>
            </div>
          ) : tickets.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="mb-6 rounded-full bg-accent p-6">
                  <MessageSquare className="size-10 text-primary" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight">
                  {L("لا توجد تذاكر بعد", "No tickets yet")}
                </h3>
                <p className="mt-2 mb-8 max-w-md text-muted-foreground leading-relaxed">
                  {L(
                    "أنشئ أول تذكرة دعم للحصول على مساعدة من فريقنا.",
                    "Create your first support ticket to get help from our team."
                  )}
                </p>
                <Button size="lg" asChild>
                  <Link href="/support/new">
                    <Plus className="size-5" />
                    {L("إنشاء تذكرة", "Create ticket")}
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4">
              {tickets.map((ticket) => {
                const cfg = statusConfig[ticket.status];
                const StatusIcon = cfg.icon;
                return (
                  <Link key={ticket.id} href={`/support/${ticket.id}`} className="group block">
                    <Card className="hover-lift">
                      <CardContent className="p-5 sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-3">
                              <h3 className="truncate text-base font-semibold tracking-tight transition-colors group-hover:text-primary">
                                {ticket.title}
                              </h3>
                              <Badge variant={cfg.variant}>
                                <StatusIcon className="size-3" />
                                {L(cfg.ar, cfg.en)}
                              </Badge>
                            </div>
                            <p className="line-clamp-2 text-sm text-muted-foreground leading-relaxed">
                              {ticket.message}
                            </p>
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                              {ticket.category && (
                                <span className="rounded-md bg-muted px-2 py-1 font-medium">
                                  {ticket.category}
                                </span>
                              )}
                              <span>
                                {new Date(ticket.createdAt).toLocaleDateString(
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
