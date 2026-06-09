"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import type { SupportTicket, SupportStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
  Tag,
  CalendarDays,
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
  const { user } = useAuthStore();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push("/login?redirect=/support");
      return;
    }
    if (params.id) {
      fetchTicket(params.id as string);
    }
  }, [user, params.id, router]);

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

  if (!user) return null;

  if (loading) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-12 lg:py-16">
        <div className="space-y-6">
          <Skeleton className="h-9 w-40 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-muted-foreground">
          {L("التذكرة غير موجودة", "Ticket not found")}
        </p>
        <Button asChild className="mt-4">
          <Link href="/support">{L("العودة للتذاكر", "Back to tickets")}</Link>
        </Button>
      </div>
    );
  }

  const cfg = statusConfig[ticket.status];
  const StatusIcon = cfg.icon;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="space-y-8">
          <div className="space-y-4">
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
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {L("تذكرة", "Ticket")} #{ticket.id.slice(0, 8)}
                </p>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {ticket.title}
                </h1>
              </div>
              <Badge variant={cfg.variant} className="shrink-0">
                <StatusIcon className="size-3.5" />
                {L(cfg.ar, cfg.en)}
              </Badge>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{L("تفاصيل التذكرة", "Ticket details")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-surface p-4">
                  <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground">
                    <Tag className="size-3.5" />
                    {L("الفئة", "Category")}
                  </p>
                  <p className="mt-1 font-medium">
                    {ticket.category || L("عام", "General")}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-4">
                  <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground">
                    <CalendarDays className="size-3.5" />
                    {L("تاريخ الإنشاء", "Created")}
                  </p>
                  <p className="mt-1 font-medium">
                    {new Date(ticket.createdAt).toLocaleString(
                      locale === "ar" ? "ar-EG" : "en-US"
                    )}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-muted-foreground">
                  {L("الرسالة", "Message")}
                </p>
                <div className="rounded-lg border border-border bg-surface p-4">
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {ticket.message}
                  </p>
                </div>
              </div>

              {ticket.attachments && (
                <div>
                  <p className="mb-2 text-sm font-medium text-muted-foreground">
                    {L("المرفقات", "Attachments")}
                  </p>
                  <div className="space-y-1 text-sm">
                    {JSON.parse(ticket.attachments).map(
                      (url: string, idx: number) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-primary hover:underline"
                        >
                          {L("مرفق", "Attachment")} {idx + 1}
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}

              <div className="border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  {L("آخر تحديث:", "Last updated:")}{" "}
                  {new Date(ticket.updatedAt).toLocaleString(
                    locale === "ar" ? "ar-EG" : "en-US"
                  )}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
