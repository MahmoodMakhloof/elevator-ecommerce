"use client";

import * as React from "react";
import Link from "next/link";
import {
  BadgePercent,
  BarChart3,
  ChevronLeft,
  CircleCheckBig,
  ClipboardList,
  FolderTree,
  Flag,
  HandCoins,
  LifeBuoy,
  Package,
  PackagePlus,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Store,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  Scale,
  CalendarX,
  Factory,
  PackageX,
  Truck,
  Search,
} from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import {
  NEEDS_ACTION_SOURCES,
  buildNeedsAction,
  isOverdue,
  waitingLabel,
  type NeedsActionKey,
} from "@/lib/dashboard/needs-action";
import type { Order } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DateText,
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

type AdminStats = {
  users: number;
  traders: number;
  items: number;
  listings: number;
  orders: number;
  paidOrders: number;
  deliveredOrders: number;
  totalRevenue: number;
  commission: {
    total: number;
    paid: number;
    pending: number;
  };
};

const RECENT_ORDERS = 8;

const NEEDS_ACTION_ICONS: Record<NeedsActionKey, React.ReactNode> = {
  orderDeposits: <Wallet />,
  cabinDeposits: <Receipt />,
  commissionPayments: <HandCoins />,
  tenderPayments: <Receipt />,
  providerSubscriptions: <Receipt />,
  serviceRequests: <Wrench />,
  cabinDisputes: <Scale />,
  contractVisitDisputes: <CalendarX />,
  instantJobDisputes: <Scale />,
  cabinEscalated: <Factory />,
  subOrdersNeedSourcing: <PackageX />,
  subOrdersDeliveryFailed: <Truck />,
  customerVerifications: <ShieldCheck />,
  partnerApplications: <Store />,
  marketReports: <Flag />,
  serviceReports: <Flag />,
  usedReports: <Flag />,
  usedListings: <ShoppingBag />,
  pendingReview: <BadgePercent />,
  itemRequests: <PackagePlus />,
  returns: <RotateCcw />,
  supportTickets: <LifeBuoy />,
  walletTopups: <Wallet />,
  marketSubscriptions: <Receipt />,
  marketFeatured: <Receipt />,
  platformCharges: <Receipt />,
  marketPayments: <Receipt />,
  jobPayments: <Receipt />,
  walletWithdrawals: <HandCoins />,
  walletAdjustments: <Wallet />,
  financialDispositions: <Scale />,
  referralReview: <Users />,
  dealRewards: <HandCoins />,
  dealRewardDisputes: <Scale />,
  supplierTasks: <Search />,
  pilotWaitlist: <Store />,
};

const SHORTCUTS = [
  { label: "إدارة التجار", href: "/dashboard/traders", icon: <Users /> },
  { label: "إدارة الأصناف", href: "/dashboard/items", icon: <Package /> },
  { label: "إدارة التصنيفات", href: "/dashboard/categories", icon: <FolderTree /> },
  { label: "عرض التحليلات", href: "/dashboard/analytics", icon: <BarChart3 /> },
];

export default function AdminDashboardPage() {
  const stats = useAsync(() => apiClient.getAdminStats() as Promise<AdminStats>, []);

  const needsAction = useAsync(async () => buildNeedsAction(await apiClient.getOpsInbox()), []);

  // Only the recent rows are shown, so ask for just those instead of every order.
  const orders = useAsync(() => apiClient.getOrders({ limit: RECENT_ORDERS }) as Promise<Order[]>, []);
  const recentOrders = React.useMemo(
    () =>
      [...(orders.data ?? [])]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, RECENT_ORDERS),
    [orders.data],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="لوحة التحكم" description="نظرة عامة على أداء المنصة وما يحتاج إلى إجراء" className="mb-0 md:mb-0" />

      {/* KPI row */}
      {stats.loading && !stats.data ? (
        <LoadingState variant="cards" count={7} />
      ) : stats.error ? (
        <ErrorState error={stats.error} onRetry={stats.reload} />
      ) : stats.data ? (
        <KpiGrid stats={stats.data} />
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        {/* Recent orders */}
        <Section
          className="lg:col-span-2"
          title="أحدث الطلبات"
          icon={<ShoppingBag />}
          flush
          actions={
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/orders">
                عرض كل الطلبات
                <ChevronLeft className="ltr:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          {orders.loading && !orders.data ? (
            <div className="p-4 sm:p-5">
              <LoadingState variant="list" count={4} />
            </div>
          ) : orders.error ? (
            <div className="p-4 sm:p-5">
              <ErrorState compact error={orders.error} onRetry={orders.reload} />
            </div>
          ) : (
            <ResponsiveTable
              // The table sits inside the section card: drop its own frame.
              className="[&>div:first-child]:rounded-none [&>div:first-child]:border-0 [&>div:first-child]:shadow-none [&>ul]:p-4"
              data={recentOrders}
              getRowKey={(o) => o.id}
              rowHref={(o) => `/dashboard/orders/${o.id}`}
              empty={
                <div className="p-4 sm:p-5">
                  <EmptyState
                    compact
                    icon={<ShoppingBag />}
                    title="لا توجد طلبات بعد"
                    description="ستظهر أحدث طلبات الأصناف هنا فور وصولها."
                  />
                </div>
              }
              columns={[
                {
                  key: "id",
                  header: "رقم الطلب",
                  cell: (o) => <bdi dir="ltr">#{o.id.slice(0, 8)}</bdi>,
                  mobile: "title",
                },
                { key: "customer", header: "العميل", cell: (o) => o.user?.name ?? "—", mobile: "subtitle" },
                { key: "status", header: "الحالة", cell: (o) => <StatusBadge status={o.status} />, mobile: "badge" },
                { key: "total", header: "الإجمالي", cell: (o) => <Money amount={o.total} />, className: "text-end" },
                {
                  key: "date",
                  header: "التاريخ",
                  cell: (o) => <DateText value={o.createdAt} relative className="text-muted-foreground" />,
                },
              ]}
            />
          )}
        </Section>

        <div className="flex flex-col gap-6">
          {/* Needs action */}
          <Section
            title="تحتاج إجراء"
            description="القوائم التي تنتظر مراجعة أو اعتمادًا من الإدارة"
            icon={<ClipboardList />}
            flush
          >
            {needsAction.loading && !needsAction.data ? (
              <NeedsActionSkeleton />
            ) : needsAction.data && needsAction.data.length > 0 ? (
              <NeedsActionList rows={needsAction.data} />
            ) : (
              <div className="p-4 sm:p-5">
                <ErrorState compact onRetry={needsAction.reload} />
              </div>
            )}
          </Section>

          {/* Shortcuts (kept from the previous dashboard's quick actions) */}
          <Section title="اختصارات" flush>
            <ul className="grid grid-cols-2 gap-2 p-4 sm:p-5">
              {SHORTCUTS.map((s) => (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    className="flex h-full items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
                  >
                    {s.icon}
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function KpiGrid({ stats }: { stats: AdminStats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="المستخدمون"
        value={formatNumber(stats.users ?? 0)}
        hint="المستخدمون المسجلون"
        icon={<Users />}
        href="/dashboard/users"
      />
      <StatCard
        label="التجار النشطون"
        value={formatNumber(stats.traders ?? 0)}
        hint="حسابات التجار النشطة"
        icon={<Store />}
        href="/dashboard/traders"
      />
      <StatCard
        label="الأصناف"
        value={formatNumber(stats.items ?? 0)}
        hint={`${formatNumber(stats.listings ?? 0)} عروض نشطة`}
        icon={<Package />}
        href="/dashboard/items"
      />
      <StatCard
        label="الطلبات"
        value={formatNumber(stats.orders ?? 0)}
        hint={`مدفوعة ${formatNumber(stats.paidOrders ?? 0)} · مسلّمة ${formatNumber(stats.deliveredOrders ?? 0)}`}
        icon={<ShoppingBag />}
        tone="info"
        href="/dashboard/orders"
      />
      <StatCard
        className="sm:col-span-2"
        label="العمولات"
        value={<Money amount={stats.commission?.total} />}
        hint={
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              {"المحصّلة "}
              <Money amount={stats.commission?.paid} className="font-semibold text-success" />
            </span>
            <span>
              {"المستحقة "}
              <Money amount={stats.commission?.pending} className="font-semibold text-warning-text" />
            </span>
          </span>
        }
        icon={<HandCoins />}
        tone="primary"
        href="/dashboard/commissions"
      />
      <StatCard
        label="إجمالي الإيرادات"
        value={<Money amount={stats.totalRevenue} />}
        hint={`من ${formatNumber(stats.paidOrders ?? 0)} طلبات مدفوعة`}
        icon={<TrendingUp />}
        tone="success"
      />
    </div>
  );
}

function NeedsActionList({ rows }: { rows: ReturnType<typeof buildNeedsAction> }) {
  const allClear = rows.every((r) => r.count === 0);
  return (
    <>
      {allClear ? (
        <p className="flex items-center gap-2 border-b border-border bg-success-soft px-4 py-2.5 text-sm font-medium text-success sm:px-5">
          <CircleCheckBig className="size-4 shrink-0" aria-hidden="true" />
          لا توجد قوائم معلّقة الآن
        </p>
      ) : null}
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.key}>
            <Link
              href={row.href}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded [&_svg]:size-4",
                  row.count > 0 ? "bg-warning-soft text-warning-text" : "bg-muted text-muted-foreground",
                )}
                aria-hidden="true"
              >
                {NEEDS_ACTION_ICONS[row.key]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span
                  className={cn(
                    "truncate text-sm",
                    row.count > 0 ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {row.label}
                </span>
                {waitingLabel(row.oldestAgeHours) ? (
                  <span
                    className={cn(
                      "truncate text-xs",
                      isOverdue(row.oldestAgeHours) ? "text-warning-text" : "text-muted-foreground",
                    )}
                  >
                    {waitingLabel(row.oldestAgeHours)}
                  </span>
                ) : null}
              </span>
              <Badge variant={row.count > 0 ? "warning" : "neutral"} className="numeric min-w-7">
                {formatNumber(row.count)}
              </Badge>
              <ChevronLeft
                className="size-4 shrink-0 text-muted-foreground ltr:rotate-180"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function NeedsActionSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">جاري التحميل…</span>
      <ul className="divide-y divide-border">
      {NEEDS_ACTION_SOURCES.map((s) => (
        <li key={s.key} className="flex items-center gap-3 px-4 py-3 sm:px-5">
          <Skeleton className="size-8 shrink-0 rounded" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-5 w-8 rounded-full" />
        </li>
      ))}
      </ul>
    </div>
  );
}
