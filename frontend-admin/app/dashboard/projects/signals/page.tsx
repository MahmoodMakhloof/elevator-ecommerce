"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Building2, Eye, RefreshCw, ShieldCheck, TrendingDown, UserX } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { formatPercent, projectStatusLabel } from "@/lib/projects";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatCard,
  StatusBadge,
} from "@/components/admin";

/**
 * Disintermediation / circumvention monitoring (docs/BREAK-THE-SYSTEM-CASES.md,
 * case 2). Surfaces two off-platform-deal patterns:
 *  - customers who took offers and never converted (BOM harvesting), and
 *  - suppliers with a high post-award cancellation rate (likely direct deals).
 */
interface AbandonedEntry {
  projectId: string;
  projectName: string;
  status: string;
  customer: { id: string; name: string; email: string; phone?: string };
  offersCount: number;
  bestOfferTotal: number | null;
  currency: string;
  offersGeneratedAt: string | null;
  daysSinceOffers: number | null;
}

interface RepeatCustomer {
  customer: { id: string; name: string; email: string; phone?: string };
  count: number;
}

interface SupplierStat {
  trader: { id: string; companyName?: string; isVerified?: boolean; rating?: number };
  awardedOrders: number;
  cancelledOrders: number;
  cancellationRate: number;
  flagged: boolean;
}

interface SignalsResponse {
  staleDays: number;
  abandonedAfterOffers: AbandonedEntry[];
  repeatCustomers: RepeatCustomer[];
  supplierCancellationStats: SupplierStat[];
  flaggedSuppliers: SupplierStat[];
}

const STALE_OPTIONS = [
  { value: "7", label: "متروكة لأكثر من ٧ أيام" },
  { value: "14", label: "متروكة لأكثر من ١٤ يومًا" },
  { value: "30", label: "متروكة لأكثر من ٣٠ يومًا" },
];

function ContactLine({ email, phone }: { email: string; phone?: string }) {
  return (
    <span className="flex min-w-0 flex-wrap gap-x-1.5 text-xs text-muted-foreground">
      <bdi dir="ltr" className="truncate">
        {email}
      </bdi>
      {phone ? (
        <>
          <span aria-hidden="true">•</span>
          <bdi dir="ltr">{phone}</bdi>
        </>
      ) : null}
    </span>
  );
}

export default function ProjectRiskSignalsPage() {
  const [staleDays, setStaleDays] = useState(14);

  const { data, error, loading, refreshing, reload } = useAsync(
    async () =>
      (await apiClient.get("/admin/projects/disintermediation-signals", {
        params: { staleDays },
      })) as SignalsResponse,
    [staleDays],
  );

  // A failed manual refresh keeps the figures on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث البيانات");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  return (
    <div>
      <PageHeader
        title="مؤشرات المخاطر"
        description="صفقات محتملة خارج المنصة: مشاريع متروكة بعد تلقي العروض وموردون بمعدلات إلغاء مرتفعة بعد الترسية."
        actions={
          <>
            <Select value={String(staleDays)} onValueChange={(v) => setStaleDays(parseInt(v, 10))}>
              <SelectTrigger className="w-[210px]" aria-label="مدة عدم النشاط">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STALE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>
              <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
              تحديث
            </Button>
          </>
        }
      />

      {loading && !data ? (
        <LoadingState variant="page" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <div aria-busy={refreshing} className={cn("flex flex-col gap-6 transition-opacity", refreshing && "opacity-60")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="متروكة بعد تلقي العروض"
              value={formatNumber(data.abandonedAfterOffers.length)}
              icon={<Eye />}
              tone="warning"
            />
            <StatCard
              label="عملاء يكررون ترك المشاريع"
              value={formatNumber(data.repeatCustomers.length)}
              icon={<UserX />}
              tone="danger"
            />
            <StatCard
              label="موردون تحت المراقبة"
              value={formatNumber(data.flaggedSuppliers.length)}
              icon={<TrendingDown />}
              tone="danger"
            />
          </div>

          {data.repeatCustomers.length > 0 ? (
            <Section
              title="عملاء يتركون المشاريع بشكل متكرر"
              icon={<AlertTriangle className="text-destructive" />}
              className="border-destructive/40"
            >
              <ul className="flex flex-col gap-2">
                {data.repeatCustomers.map((rc) => (
                  <li
                    key={rc.customer.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{rc.customer.name}</span>
                      <ContactLine email={rc.customer.email} phone={rc.customer.phone} />
                    </span>
                    <Badge variant="danger" className="shrink-0">
                      {formatNumber(rc.count)} مشاريع متروكة
                    </Badge>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">مشاريع متروكة بعد تلقي العروض</h2>
            <ResponsiveTable
              data={data.abandonedAfterOffers}
              getRowKey={(r) => r.projectId}
              rowHref={(r) => `/dashboard/projects/${r.projectId}`}
              empty={
                <EmptyState
                  compact
                  icon={<ShieldCheck />}
                  title="لا توجد مشاريع متروكة بعد العروض في هذه الفترة"
                  description="جرّب مدة أقصر لعدم النشاط لعرض مشاريع أحدث."
                />
              }
              columns={[
                {
                  key: "project",
                  header: "المشروع",
                  cell: (r) => <span className="font-medium">{r.projectName}</span>,
                  mobile: "title",
                },
                {
                  key: "status",
                  header: "الحالة",
                  cell: (r) => <StatusBadge status={r.status} label={projectStatusLabel(r.status)} />,
                  mobile: "badge",
                },
                {
                  key: "customer",
                  header: "العميل",
                  cell: (r) => (
                    <span className="flex min-w-0 flex-col">
                      <span>{r.customer.name}</span>
                      <ContactLine email={r.customer.email} phone={r.customer.phone} />
                    </span>
                  ),
                  mobile: "subtitle",
                },
                {
                  key: "offers",
                  header: "العروض",
                  cell: (r) => <span className="numeric">{formatNumber(r.offersCount)}</span>,
                  className: "text-end",
                },
                {
                  key: "best",
                  header: "أفضل عرض",
                  cell: (r) =>
                    r.bestOfferTotal == null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <Money amount={r.bestOfferTotal} />
                    ),
                  className: "text-end",
                },
                {
                  key: "days",
                  header: "أيام عدم النشاط",
                  cell: (r) =>
                    r.daysSinceOffers == null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="numeric">{formatNumber(r.daysSinceOffers)}</span>
                    ),
                  className: "text-end",
                },
              ]}
            />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
              معدلات إلغاء الموردين بعد الترسية
            </h2>
            <ResponsiveTable
              data={data.supplierCancellationStats}
              getRowKey={(s) => s.trader.id}
              empty={
                <EmptyState
                  compact
                  icon={<Building2 />}
                  title="لا توجد طلبات مشاريع تمت ترسيتها بعد"
                  description="ستظهر معدلات إلغاء الموردين هنا بعد أول ترسية."
                />
              }
              columns={[
                {
                  key: "supplier",
                  header: "المورد",
                  cell: (s) => <span className="font-medium">{s.trader.companyName || <bdi dir="ltr">{s.trader.id}</bdi>}</span>,
                  mobile: "title",
                },
                {
                  key: "flag",
                  header: "المراقبة",
                  cell: (s) =>
                    s.flagged ? (
                      <Badge variant="danger" className="gap-1">
                        <AlertTriangle className="size-3" aria-hidden="true" />
                        تحت المراقبة
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    ),
                  mobile: "badge",
                },
                {
                  key: "awarded",
                  header: "تمت الترسية",
                  cell: (s) => <span className="numeric">{formatNumber(s.awardedOrders)}</span>,
                  className: "text-end",
                },
                {
                  key: "cancelled",
                  header: "ملغاة",
                  cell: (s) => <span className="numeric">{formatNumber(s.cancelledOrders)}</span>,
                  className: "text-end",
                },
                {
                  key: "rate",
                  header: "النسبة",
                  cell: (s) => (
                    <span className={s.flagged ? "numeric font-semibold text-destructive" : "numeric font-semibold"}>
                      {formatPercent(s.cancellationRate * 100, 0)}
                    </span>
                  ),
                  className: "text-end",
                },
              ]}
            />
          </section>
        </div>
      ) : null}
    </div>
  );
}
