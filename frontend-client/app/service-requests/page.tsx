"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { ServiceRequest } from "@/lib/services/types";
import { STATUS_META, SERVICE_TYPE_META } from "@/lib/services/labels";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { ChevronLeft, ClipboardList, MapPin, Wrench } from "lucide-react";
import { offerRequestHref } from "@/lib/services/offer-request";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

const TONE_VARIANT: Record<string, BadgeVariant> = {
  neutral: "secondary",
  warning: "warning",
  info: "info",
  success: "success",
  danger: "destructive",
};

export default function ServiceRequestsPage() {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const { ready: authReady } = useRequireAuth();
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getMyServiceRequests();
      setRequests(Array.isArray(data) ? data : []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) load();
  }, [authReady]);

  if (!authReady) {
    return (
      <PageContainer>
        <RequestsSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {ar ? "حسابي" : "My account"}
          </Badge>
        }
        title={ar ? "طلبات الخدمة" : "Service requests"}
        description={
          ar
            ? "معاينات التركيب والصيانة والإصلاح التي حجزتها سابقًا. الطلبات الجديدة تُرسل الآن إلى فنيين وشركات موثّقين يرسلون عروضهم."
            : "The installation, maintenance and repair inspections you booked earlier. New requests now go to verified technicians and companies, who send offers."
        }
        actions={
          <Button variant="electric" asChild>
            <Link href={offerRequestHref()}>
              <Wrench className="size-4" />
              {ar ? "اطلب عروض فنيين وشركات" : "Get offers from technicians"}
            </Link>
          </Button>
        }
      />

      {loading ? (
        <RequestsSkeleton />
      ) : error ? (
        <ErrorState
          title={ar ? "تعذّر تحميل طلبات الخدمة" : "We couldn't load your service requests"}
          description={
            ar ? "حدث خطأ غير متوقع. حاول مرة أخرى." : "Something went wrong. Please try again."
          }
          onRetry={load}
        />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title={ar ? "لا توجد طلبات خدمة بعد" : "No service requests yet"}
          description={
            ar
              ? "لتركيب أسانسير جديد أو صيانة دورية أو إصلاح عطل، اطلب عروضًا من فنيين وشركات موثّقين، وتابعها في «طلبات الفنيين»."
              : "For a new installation, a maintenance contract or a repair, get offers from verified technicians and companies and follow them in “Technician requests”."
          }
          action={
            <Button variant="electric" asChild>
              <Link href={offerRequestHref()}>{ar ? "اطلب عروض فنيين وشركات" : "Get offers from technicians"}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {requests.map((request, idx) => {
            const typeMeta = SERVICE_TYPE_META[request.type];
            const statusMeta = STATUS_META[request.status];
            return (
              <motion.div
                key={request.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
              >
                <Link href={`/service-requests/${request.id}`} className="group block">
                  <Card className="hover-lift overflow-hidden">
                    <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                          <typeMeta.icon className="size-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold tracking-tight">#{request.referenceCode}</p>
                            <Badge variant={TONE_VARIANT[statusMeta.tone]}>
                              {ar ? statusMeta.ar : statusMeta.en}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {ar ? typeMeta.ar : typeMeta.en}
                            <span className="mx-1.5 text-border-strong">·</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3.5" />
                              {request.city}
                            </span>
                            <span className="mx-1.5 text-border-strong">·</span>
                            {formatDate(request.createdAt, locale)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-5 sm:justify-end">
                        <div className="text-start sm:text-end">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">
                            {ar ? "رسوم المعاينة" : "Inspection fee"}
                          </p>
                          <p className="text-lg font-semibold tabular-nums text-foreground">
                            {formatCurrency(request.inspectionFee)}
                          </p>
                        </div>
                        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-foreground">
                          <ChevronLeft className="size-4 ltr:rotate-180" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

function RequestsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-md" />
        ))}
      </div>
    </div>
  );
}
