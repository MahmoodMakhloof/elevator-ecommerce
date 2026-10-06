"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { ServiceRequest } from "@/lib/services/types";
import { STATUS_META, SERVICE_TYPE_META } from "@/lib/services/labels";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ListPageSkeleton } from "@/components/ui/list-page-skeleton";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { ChevronLeft, ClipboardList, MapPin, Wrench } from "lucide-react";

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
        <ListPageSkeleton rows={4} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={ar ? "طلبات الخدمة" : "Service requests"}
        description={
          ar
            ? "تابع حالة معاينات التركيب والصيانة والإصلاح اللي طلبتها."
            : "Track the status of the installation, maintenance and repair inspections you've booked."
        }
        actions={
          <Button variant="electric" size="lg" asChild>
            <Link href="/services">
              <Wrench className="size-4" />
              {ar ? "احجز معاينة" : "Book an inspection"}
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
              ? "احجز معاينة لتركيب أسانسير جديد أو صيانة دورية أو إصلاح عطل."
              : "Book an inspection for a new installation, a maintenance contract or a breakdown repair."
          }
          action={
            <Button size="lg" asChild>
              <Link href="/services">{ar ? "احجز معاينة" : "Book an inspection"}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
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
                <Link href={`/service-requests/${request.id}`} className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                  <Card className="hover-lift overflow-hidden">
                    <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                          <typeMeta.icon className="size-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-body font-semibold tabular-nums">#{request.referenceCode}</p>
                            <StatusBadge
                              status={request.status}
                              domain="service-request"
                              label={ar ? statusMeta.ar : statusMeta.en}
                            />
                          </div>
                          <p className="text-small text-muted-foreground">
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
                          <p className="text-caption text-muted-foreground">
                            {ar ? "رسوم المعاينة" : "Inspection fee"}
                          </p>
                          <p className="text-h3 tabular-nums text-foreground">
                            {formatCurrency(request.inspectionFee)}
                          </p>
                        </div>
                        <span aria-hidden="true" className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-foreground">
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

/** Row skeletons only — the PageHeader above is already rendered. */
function RequestsSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      {Array.from({ length: 4 }).map((_, idx) => (
        <Skeleton key={idx} className="h-36 rounded-md sm:h-24" />
      ))}
    </div>
  );
}
