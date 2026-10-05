"use client";

import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { Landmark, Scale, TrendingDown, TrendingUp, X } from "lucide-react";

import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatCard,
} from "@/components/admin";

interface TraderBalance {
  traderId: string;
  trader: {
    id: string;
    companyName: string | null;
    user: {
      name: string;
      email: string;
    } | null;
  };
  payable: number;
  receivable: number;
  netBalance: number;
  subOrdersCount: number;
  projectOrdersCount: number;
  totalCommission: number;
}

/** Net balance colour, unchanged from the previous page: zero and above read as green. */
function netClass(n: number) {
  return n >= 0 ? "text-success" : "text-destructive";
}

export default function TradersBalancesPage() {
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getTradersBalances()) as TraderBalance[] | null) ?? [],
    [],
  );

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل بيانات الموردين");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  const traders = useMemo(() => data ?? [], [data]);
  const [search, setSearch] = useState("");

  const filteredTraders = traders.filter((trader) => {
    const searchTerm = search.toLowerCase();
    const companyName = trader.trader.companyName?.toLowerCase() || "";
    const userName = trader.trader.user?.name?.toLowerCase() || "";
    const email = trader.trader.user?.email?.toLowerCase() || "";
    return companyName.includes(searchTerm) || userName.includes(searchTerm) || email.includes(searchTerm);
  });

  const totals = traders.reduce(
    (acc, trader) => {
      acc.totalPayable += trader.payable;
      acc.totalReceivable += trader.receivable;
      acc.totalNetBalance += trader.netBalance;
      return acc;
    },
    { totalPayable: 0, totalReceivable: 0, totalNetBalance: 0 },
  );

  const traderName = (t: TraderBalance) => t.trader.companyName || t.trader.user?.name || "غير محدد";

  return (
    <div>
      <PageHeader title="أرصدة التجار" description="مستحقات المنصة للموردين ومستحقاتها عليهم، والرصيد الصافي لكل مورد." />

      {loading && !data ? (
        <div className="flex flex-col gap-6">
          <LoadingState variant="cards" count={3} />
          <LoadingState variant="table" />
        </div>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <StatCard
                label="إجمالي المستحقات (له)"
                value={<Money amount={totals.totalPayable} />}
                hint="ما يجب على المنصة للموردين"
                icon={<TrendingUp />}
                tone="success"
                emphasis
              />
              <StatCard
                label="إجمالي المستحقات (عليه)"
                value={<Money amount={totals.totalReceivable} />}
                hint="ما يجب على الموردين للمنصة"
                icon={<TrendingDown />}
                tone="danger"
                emphasis
              />
              <StatCard
                label="الرصيد الصافي"
                value={<Money amount={totals.totalNetBalance} />}
                hint="الفرق بين المستحقات"
                icon={<Scale />}
                tone={totals.totalNetBalance >= 0 ? "success" : "danger"}
                emphasis
              />
            </div>

            <SearchInput value={search} onChange={setSearch} placeholder="ابحث باسم المورد أو البريد" className="sm:max-w-sm" />

            <ResponsiveTable
              data={filteredTraders}
              getRowKey={(t) => t.traderId}
              rowHref={(t) => `/dashboard/financial/traders/${t.traderId}`}
              empty={
                search ? (
                  <EmptyState
                    icon={<Landmark />}
                    title="لا توجد نتائج"
                    description="جرّب البحث باسم آخر أو بالبريد الإلكتروني."
                    action={
                      <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                        <X aria-hidden="true" />
                        مسح البحث
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<Landmark />}
                    title="لا يوجد موردون"
                    description="تظهر أرصدة الموردين هنا بعد إسناد أول طلب لهم."
                  />
                )
              }
              columns={[
                {
                  key: "name",
                  header: "المورد",
                  cell: (t) => (
                    <span className="flex min-w-0 flex-col">
                      <span dir="auto" className="text-start font-medium text-foreground">{traderName(t)}</span>
                      {t.trader.user?.email ? (
                        <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                          {t.trader.user.email}
                        </bdi>
                      ) : null}
                    </span>
                  ),
                  className: "min-w-[12rem]",
                  mobile: "title",
                },
                {
                  key: "payable",
                  header: "مستحقات (له)",
                  cell: (t) => <Money amount={t.payable} className="font-medium text-success" />,
                  className: "text-end",
                },
                {
                  key: "receivable",
                  header: "مستحقات (عليه)",
                  cell: (t) => <Money amount={t.receivable} className="font-medium text-destructive" />,
                  className: "text-end",
                },
                {
                  key: "net",
                  header: "الرصيد الصافي",
                  cell: (t) => <Money amount={t.netBalance} className={`font-semibold ${netClass(t.netBalance)}`} />,
                  className: "text-end",
                },
                {
                  key: "subOrders",
                  header: "عدد الطلبات الفرعية",
                  cell: (t) => <span className="numeric">{formatNumber(t.subOrdersCount)}</span>,
                },
                {
                  key: "projectOrders",
                  header: "عدد طلبات المشاريع",
                  cell: (t) => <span className="numeric">{formatNumber(t.projectOrdersCount)}</span>,
                },
                {
                  key: "commission",
                  header: "إجمالي العمولة",
                  cell: (t) => <Money amount={t.totalCommission} className="font-medium text-info" />,
                  className: "text-end",
                },
                {
                  key: "actions",
                  header: "الإجراءات",
                  cell: (t) => (
                    <div className="relative z-10 w-fit">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/dashboard/financial/traders/${t.traderId}`}>التفاصيل</Link>
                      </Button>
                    </div>
                  ),
                  mobile: "hidden",
                },
              ]}
            />
          </div>
        </div>
      )}
    </div>
  );
}
