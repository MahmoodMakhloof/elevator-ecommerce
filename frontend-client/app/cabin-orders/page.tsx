"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { CabinOrder } from "@/lib/cabin/types";
import { cabinStatusLabel, cabinStatusVariant } from "@/lib/cabin/status";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ListPageSkeleton } from "@/components/ui/list-page-skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatDate, formatCurrency } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { Boxes, ChevronLeft, Package } from "lucide-react";

export default function CabinOrdersPage() {
  const { t, locale } = useI18n();
  const { ready } = useRequireAuth();
  const [orders, setOrders] = useState<CabinOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getCabinOrders();
      setOrders(data ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ready) {
      loadOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!ready) {
    return (
      <PageContainer>
        <ListPageSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {t.common.myAccount}
          </Badge>
        }
        title={t.cabinOrders.title}
        description={t.cabinOrders.description}
        actions={
          <Button variant="outline" asChild>
            <Link href="/orders">
              <Package className="size-4" />
              {t.orders.myOrders}
            </Link>
          </Button>
        }
      />

      {loading ? (
        <ListPageSkeleton />
      ) : error ? (
        <ErrorState
          title={t.cabinOrders.loadFailed}
          description={t.cabinOrders.errorDescription}
          onRetry={loadOrders}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Boxes />}
          title={t.cabinOrders.empty}
          description={t.cabinOrders.emptyDescription}
          action={
            <Button variant="electric" asChild>
              <Link href="/design-cabin">{t.cabinOrders.designCabin}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          {orders.map((order, idx) => (
            <motion.div
              key={order.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
            >
              <Link href={`/cabin-orders/${order.id}`} className="group block">
                <Card className="hover-lift overflow-hidden">
                  <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
                    {/* Identity + meta */}
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                        <Boxes className="size-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono font-semibold tracking-tight" dir="ltr">
                            {order.orderNumber}
                          </p>
                          <Badge variant={cabinStatusVariant(order.status)}>
                            {cabinStatusLabel(order.status, locale)}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {formatDate(order.createdAt, locale)}
                          {order.manufacturer && (
                            <>
                              <span className="mx-1.5 text-border-strong">·</span>
                              {order.manufacturer.companyName}
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Total + action */}
                    <div className="flex items-center justify-between gap-5 sm:justify-end">
                      <div className="text-start sm:text-end">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t.orders.orderTotal}
                        </p>
                        <p className="text-lg font-semibold tabular-nums text-foreground" dir="ltr">
                          {formatCurrency(order.total, locale, order.currency)}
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
          ))}
        </div>
      )}
    </PageContainer>
  );
}
