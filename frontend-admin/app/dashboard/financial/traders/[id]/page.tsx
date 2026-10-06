"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { FileText, Package, Percent, Scale, TrendingDown, TrendingUp, UserRound } from "lucide-react";

import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatCard,
  StatusBadge,
  type ResponsiveColumn,
} from "@/components/admin";

interface SubOrderItem {
  id: string;
  type: "SUBORDER";
  orderId: string;
  orderNumber: string;
  total: number;
  commission: number;
  status: string;
  deliveredAt: Date | null;
}

interface ProjectOrderItem {
  id: string;
  type: "PROJECT_ORDER";
  orderNumber: string;
  total: number;
  commission: number;
  status: string;
  deliveredAt: Date | null;
}

type BreakdownItem = SubOrderItem | ProjectOrderItem;

interface BreakdownData {
  subOrders: SubOrderItem[];
  projectOrders: ProjectOrderItem[];
  summary: {
    totalSubOrders: number;
    totalProjectOrders: number;
    totalCommission: number;
    subOrdersCommission: number;
    projectOrdersCommission: number;
  };
}

interface TraderBalance {
  payable: number;
  receivable: number;
  netBalance: number;
}

interface TraderInfo {
  companyName?: string | null;
  user?: { name?: string; email?: string } | null;
}

type View = "all" | "suborders" | "projectorders";

const TITLE = "تفاصيل الرصيد المالي";
const BACK_HREF = "/dashboard/financial/traders";

function orderHref(item: BreakdownItem) {
  return item.type === "SUBORDER" ? `/dashboard/orders/${item.orderId}` : `/dashboard/projects/orders/${item.id}`;
}

export default function TraderBalanceDetailsPage() {
  const params = useParams();
  const traderId = params.id as string;
  const [view, setView] = useState<View>("all");

  const { data, error, loading, reload } = useAsync(async () => {
    if (!traderId) return null;
    const [balance, breakdown, trader] = await Promise.all([
      apiClient.getTraderBalanceDetails(traderId) as Promise<TraderBalance | null>,
      apiClient.getTraderBalanceBreakdownUnified(traderId) as Promise<BreakdownData | null>,
      apiClient.getTrader(traderId) as Promise<TraderInfo | null>,
    ]);
    return { balance, breakdown, trader };
  }, [traderId]);

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل البيانات");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader title={TITLE} backHref={BACK_HREF} />
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        <PageHeader title={TITLE} backHref={BACK_HREF} />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }

  const balance = data?.balance;
  const breakdown = data?.breakdown;
  const trader = data?.trader;

  if (!balance || !breakdown) {
    return (
      <div>
        <PageHeader title={TITLE} backHref={BACK_HREF} />
        <EmptyState icon={<UserRound />} title="لم يتم العثور على المورد" description="ربما حُذف المورد أو أن الرابط غير صحيح." />
      </div>
    );
  }

  const { summary } = breakdown;
  const traderName = trader ? trader.companyName || trader.user?.name || "غير محدد" : undefined;

  // "All" is sorted by delivery date (newest first); the per-type views keep the server order.
  const rows: BreakdownItem[] =
    view === "suborders"
      ? breakdown.subOrders
      : view === "projectorders"
        ? breakdown.projectOrders
        : [...breakdown.subOrders, ...breakdown.projectOrders].sort((a, b) => {
            const dateA = a.deliveredAt ? new Date(a.deliveredAt).getTime() : 0;
            const dateB = b.deliveredAt ? new Date(b.deliveredAt).getTime() : 0;
            return dateB - dateA;
          });

  const emptyTitle =
    view === "suborders" ? "لا توجد طلبات فرعية مكتملة" : view === "projectorders" ? "لا توجد طلبات مشاريع مكتملة" : "لا توجد طلبات مكتملة";

  const columns: ResponsiveColumn<BreakdownItem>[] = [
    ...(view === "all"
      ? [
          {
            key: "type",
            header: "النوع",
            cell: (item: BreakdownItem) =>
              item.type === "SUBORDER" ? <Badge variant="info">الطلب الفرعي</Badge> : <Badge variant="primary">طلب مشروع</Badge>,
          } satisfies ResponsiveColumn<BreakdownItem>,
        ]
      : []),
    {
      key: "number",
      header: "رقم الطلب",
      cell: (item) => <bdi dir="ltr" className="font-medium">{item.orderNumber}</bdi>,
      mobile: "title",
    },
    { key: "total", header: "الإجمالي", cell: (item) => <Money amount={item.total} />, className: "text-end" },
    {
      key: "commission",
      header: "عمولة المنصة",
      cell: (item) => <Money amount={item.commission} className="font-medium text-destructive" />,
      className: "text-end",
    },
    {
      key: "delivered",
      header: "تاريخ التسليم",
      cell: (item) => <DateText value={item.deliveredAt} fallback="-" className="text-muted-foreground" />,
    },
    { key: "status", header: "الحالة", cell: (item) => <StatusBadge status={item.status} />, mobile: "badge" },
    {
      key: "actions",
      header: "الإجراءات",
      cell: (item) => (
        <div className="relative z-10 w-fit">
          <Button variant="outline" size="sm" asChild>
            <Link href={orderHref(item)}>عرض الطلب</Link>
          </Button>
        </div>
      ),
      mobile: "hidden",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={TITLE} description={traderName ? <span dir="auto">{traderName}</span> : undefined} backHref={BACK_HREF} />

      {trader ? (
        <Section title="معلومات المورد" icon={<UserRound />}>
          <InfoList>
            <InfoRow label="اسم المورد" value={<span dir="auto">{traderName}</span>} />
            <InfoRow label="البريد الإلكتروني" value={trader.user?.email || "-"} ltr={!!trader.user?.email} />
          </InfoList>
        </Section>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          label="مستحقات (له)"
          value={<Money amount={balance.payable} />}
          hint="ما يجب على المنصة للمورد"
          icon={<TrendingUp />}
          tone="success"
          emphasis
        />
        <StatCard
          label="مستحقات (عليه)"
          value={<Money amount={summary.totalCommission} />}
          hint="ما يجب على المورد للمنصة"
          icon={<TrendingDown />}
          tone="danger"
          emphasis
        />
        <StatCard
          label="الرصيد الصافي"
          value={<Money amount={balance.netBalance} />}
          hint={balance.netBalance >= 0 ? "لصالح المورد" : "لصالح المنصة"}
          icon={<Scale />}
          tone={balance.netBalance >= 0 ? "success" : "danger"}
          emphasis
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          label="عدد الطلبات الفرعية"
          value={formatNumber(summary.totalSubOrders)}
          hint={
            <>
              عمولة: <Money amount={summary.subOrdersCommission} />
            </>
          }
          icon={<Package />}
          tone="info"
        />
        <StatCard
          label="عدد طلبات المشاريع"
          value={formatNumber(summary.totalProjectOrders)}
          hint={
            <>
              عمولة: <Money amount={summary.projectOrdersCommission} />
            </>
          }
          icon={<FileText />}
          tone="info"
        />
        <StatCard
          label="إجمالي العمولة"
          value={<Money amount={summary.totalCommission} />}
          hint="من جميع الطلبات"
          icon={<Percent />}
          tone="warning"
          emphasis
        />
      </div>

      <Section title="تفاصيل الطلبات والعمولات" contentClassName="flex flex-col gap-4">
        <FilterTabs
          value={view}
          onChange={(v) => setView(v as View)}
          ariaLabel="تصفية الطلبات حسب النوع"
          options={[
            { value: "all", label: "الكل", count: summary.totalSubOrders + summary.totalProjectOrders },
            { value: "suborders", label: "الطلبات الفرعية", count: summary.totalSubOrders },
            { value: "projectorders", label: "طلبات المشاريع", count: summary.totalProjectOrders },
          ]}
        />
        <ResponsiveTable
          data={rows}
          getRowKey={(item) => `${item.type}-${item.id}`}
          rowHref={orderHref}
          empty={<EmptyState compact icon={<Package />} title={emptyTitle} description="تظهر هنا الطلبات بعد تسليمها." />}
          columns={columns}
        />
      </Section>
    </div>
  );
}
