"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Box, ClipboardList, RotateCcw, Wrench } from "lucide-react";
import { toast } from "react-hot-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiClient } from "@/lib/api/client";
import { arabicLabel } from "@/lib/i18n";

/**
 * The business lines the main analytics page did not cover: returns, cabins,
 * service requests and the project (RFQ) funnel. Each already has a page for
 * handling individual records — this answers the aggregate questions.
 */

type Trend = { current: number; previous: number; changePct: number | null };
type Ranked = Array<{ label: string; count: number }>;

interface OperationsData {
  window: { days: number };
  returns: {
    total: Trend;
    returnRatePct: number | null;
    deliveredOrders: number;
    shippingErrors: number;
    refundedAmount: number;
    avgResolutionHours: number | null;
    open: number;
    byStatus: Record<string, number>;
    byType: Record<string, number>;
    topReasons: Ranked;
    topItems: Ranked;
    topCategories: Ranked;
    bySupplier: Ranked;
  };
  cabins: {
    designsStarted: number;
    designsSubmitted: number;
    designToOrderPct: number | null;
    orders: Trend;
    cancelled: number;
    revenue: number;
    avgOrderValue: number | null;
    avgDeliveryDays: number | null;
    byStatus: Record<string, number>;
    topModels: Ranked;
  };
  services: {
    total: Trend;
    paidPct: number | null;
    inspectionFeesCollected: number;
    quoted: number;
    quoteAcceptancePct: number | null;
    acceptedValue: number;
    completed: number;
    cancelled: number;
    byStatus: Record<string, number>;
    byType: Array<{ type: string; requests: number; quoted: number; accepted: number; acceptedValue: number }>;
    topGovernorates: Ranked;
    declineReasons: Ranked;
  };
  projects: {
    total: Trend;
    funnel: Array<{ step: string; count: number }>;
    winRatePct: number | null;
    orderedValue: number;
    elevators: number;
    avgHoursToBom: number | null;
    byStatus: Record<string, number>;
  };
}

const WINDOWS = [
  { days: 7, label: "7 أيام" },
  { days: 30, label: "30 يومًا" },
  { days: 90, label: "90 يومًا" },
  { days: 365, label: "سنة" },
];

const FUNNEL_LABELS: Record<string, string> = {
  created: "مشروع جديد",
  bomConfirmed: "تأكيد قائمة المواد",
  quoted: "تم التسعير",
  ordered: "تحوّل لطلب",
};

const money = (v: number | null | undefined) =>
  v == null
    ? "—"
    : new Intl.NumberFormat("ar-EG-u-nu-latn", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(v);
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("ar-EG-u-nu-latn")}%`);
const n = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("ar-EG-u-nu-latn"));
const duration = (hours: number | null) =>
  hours == null ? "—" : hours < 48 ? `${n(Math.round(hours))} ساعة` : `${n(Math.round(hours / 24))} يوم`;

function Stat({ label, value, hint, trend }: { label: string; value: string; hint?: string; trend?: Trend }) {
  const change = trend?.changePct;
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-bold tabular-nums">{value}</span>
        {change != null && change !== 0 && (
          <span
            className={`inline-flex items-center text-xs font-medium ${change > 0 ? "text-emerald-600" : "text-red-600"}`}
            title={`الفترة السابقة: ${n(trend!.previous)}`}
          >
            {change > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
            {pct(Math.abs(change))}
          </span>
        )}
      </div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A ranked list drawn as proportional bars — readable at a glance, no chart library. */
function RankedBars({ title, rows, empty, format = n }: {
  title: string;
  rows: Ranked;
  empty: string;
  format?: (v: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.label}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span className="truncate" title={r.label}>{r.label}</span>
                  <span className="shrink-0 font-medium tabular-nums">{format(r.count)}</span>
                </div>
                <div className="h-2 rounded-full bg-muted">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

const statusRows = (byStatus: Record<string, number>): Ranked =>
  Object.entries(byStatus)
    .map(([k, count]) => ({ label: arabicLabel(k), count }))
    .sort((a, b) => b.count - a.count);

export function OperationsAnalytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<OperationsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiClient
      .getOperationsAnalytics(days)
      .then((d: OperationsData) => !cancelled && setData(d))
      .catch(() => !cancelled && toast.error("تعذر تحميل تحليلات التشغيل"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [days]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">تحليلات التشغيل</h2>
          <p className="text-sm text-muted-foreground">المرتجعات والكباين وطلبات الخدمة والمشاريع</p>
        </div>
        <div role="group" aria-label="الفترة" className="inline-flex rounded-lg border p-1">
          {WINDOWS.map((w) => (
            <button
              key={w.days}
              type="button"
              onClick={() => setDays(w.days)}
              aria-pressed={days === w.days}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                days === w.days ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <Skeleton className="h-96" />
      ) : !data ? null : (
        <Tabs defaultValue="returns" className={loading ? "opacity-60 transition-opacity" : ""}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="returns" className="gap-1.5"><RotateCcw className="h-4 w-4" />المرتجعات</TabsTrigger>
            <TabsTrigger value="cabins" className="gap-1.5"><Box className="h-4 w-4" />الكباين</TabsTrigger>
            <TabsTrigger value="services" className="gap-1.5"><Wrench className="h-4 w-4" />الخدمات</TabsTrigger>
            <TabsTrigger value="projects" className="gap-1.5"><ClipboardList className="h-4 w-4" />المشاريع</TabsTrigger>
          </TabsList>

          <TabsContent value="returns" className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="نسبة المرتجعات"
                value={pct(data.returns.returnRatePct)}
                hint={`من ${n(data.returns.deliveredOrders)} طلب تم تسليمه`}
              />
              <Stat label="طلبات الإرجاع" value={n(data.returns.total.current)} trend={data.returns.total} hint={`${n(data.returns.open)} مفتوح`} />
              <Stat label="أخطاء شحن" value={n(data.returns.shippingErrors)} hint="منتج غلط أو ناقص" />
              <Stat
                label="المبالغ المستردة"
                value={money(data.returns.refundedAmount)}
                hint={`متوسط الحل: ${duration(data.returns.avgResolutionHours)}`}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <RankedBars title="أكثر المنتجات رجوعًا (بالكمية)" rows={data.returns.topItems} empty="لا توجد مرتجعات في هذه الفترة" />
              <RankedBars title="أسباب الإرجاع" rows={data.returns.topReasons} empty="لا توجد أسباب مسجلة" />
              <RankedBars title="الأقسام الأكثر رجوعًا" rows={data.returns.topCategories} empty="لا توجد بيانات" />
              <RankedBars title="المرتجعات حسب المورد" rows={data.returns.bySupplier} empty="لا توجد بيانات" />
            </div>
          </TabsContent>

          <TabsContent value="cabins" className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="تحويل التصميم لطلب"
                value={pct(data.cabins.designToOrderPct)}
                hint={`${n(data.cabins.designsSubmitted)} من ${n(data.cabins.designsStarted)} تصميم`}
              />
              <Stat label="طلبات الكباين" value={n(data.cabins.orders.current)} trend={data.cabins.orders} hint={`${n(data.cabins.cancelled)} ملغي`} />
              <Stat label="قيمة الطلبات" value={money(data.cabins.revenue)} hint={`متوسط الطلب: ${money(data.cabins.avgOrderValue)}`} />
              <Stat
                label="متوسط مدة التسليم"
                value={data.cabins.avgDeliveryDays == null ? "—" : `${n(Math.round(data.cabins.avgDeliveryDays))} يوم`}
                hint="من الطلب حتى التسليم"
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <RankedBars title="الموديلات الأكثر تصميمًا" rows={data.cabins.topModels} empty="لا توجد تصميمات في هذه الفترة" />
              <RankedBars title="حالة الطلبات" rows={statusRows(data.cabins.byStatus)} empty="لا توجد طلبات" />
            </div>
          </TabsContent>

          <TabsContent value="services" className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="طلبات الخدمة" value={n(data.services.total.current)} trend={data.services.total} hint={`${n(data.services.completed)} مكتمل`} />
              <Stat label="دفعوا رسوم المعاينة" value={pct(data.services.paidPct)} hint={`تم تحصيل ${money(data.services.inspectionFeesCollected)}`} />
              <Stat
                label="قبول عروض الأسعار"
                value={pct(data.services.quoteAcceptancePct)}
                hint={`${n(data.services.quoted)} عرض سعر`}
              />
              <Stat label="قيمة العروض المقبولة" value={money(data.services.acceptedValue)} />
            </div>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">حسب نوع الخدمة</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {data.services.byType.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">لا توجد طلبات في هذه الفترة</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground">
                      <tr className="border-b">
                        <th className="py-2 text-start font-medium">الخدمة</th>
                        <th className="py-2 text-start font-medium">الطلبات</th>
                        <th className="py-2 text-start font-medium">تم التسعير</th>
                        <th className="py-2 text-start font-medium">مقبول</th>
                        <th className="py-2 text-start font-medium">القيمة المقبولة</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {data.services.byType.map((t) => (
                        <tr key={t.type} className="border-b last:border-0">
                          <td className="py-2">{arabicLabel(t.type)}</td>
                          <td className="py-2">{n(t.requests)}</td>
                          <td className="py-2">{n(t.quoted)}</td>
                          <td className="py-2">{n(t.accepted)}</td>
                          <td className="py-2">{money(t.acceptedValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
            <div className="grid gap-4 lg:grid-cols-2">
              <RankedBars title="المحافظات الأكثر طلبًا" rows={data.services.topGovernorates} empty="لا توجد بيانات" />
              <RankedBars title="أسباب رفض عروض الأسعار" rows={data.services.declineReasons} empty="لم يُرفض أي عرض سعر" />
            </div>
          </TabsContent>

          <TabsContent value="projects" className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="مشاريع جديدة" value={n(data.projects.total.current)} trend={data.projects.total} hint={`${n(data.projects.elevators)} مصعد`} />
              <Stat label="نسبة الفوز" value={pct(data.projects.winRatePct)} hint="مشاريع تحولت لطلبات" />
              <Stat label="قيمة الطلبات" value={money(data.projects.orderedValue)} />
              <Stat label="وقت تأكيد قائمة المواد" value={duration(data.projects.avgHoursToBom)} hint="من إنشاء المشروع" />
            </div>
            <RankedBars
              title="مسار المشروع (كم مشروع وصل لكل مرحلة)"
              rows={data.projects.funnel.map((f) => ({ label: FUNNEL_LABELS[f.step] ?? f.step, count: f.count }))}
              empty="لا توجد مشاريع في هذه الفترة"
            />
          </TabsContent>
        </Tabs>
      )}
    </section>
  );
}
