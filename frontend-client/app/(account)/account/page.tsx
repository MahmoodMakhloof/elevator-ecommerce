"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  ChevronRight,
  Package,
  Wrench,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { summarizeAccount, type AccountSummary } from "@/lib/account/summary";
import { ACCOUNT_NAV } from "@/lib/navigation/account-nav";
import { pick } from "@/lib/navigation/site-nav";
import { ACCOUNT_ICONS } from "@/components/account/AccountShell";
import { useLoyaltyTierName } from "@/components/loyalty/LoyaltyCard";
import { Stat } from "@/components/ui/stat";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CardGridSkeleton } from "@/components/ui/card-grid-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { ListPageSkeleton } from "@/components/ui/list-page-skeleton";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/layout/PageContainer";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import type { MaintenanceVisit } from "@/lib/maintenance/types";

type Status = { status?: string };

const list = <T extends Status = Status>(d: unknown): T[] => {
  const v = (d as { data?: unknown })?.data ?? d;
  return Array.isArray(v) ? (v as T[]) : [];
};

/** Visits are calendar dates stored as UTC midnight — format them in UTC so the day never shifts. */
const formatVisitDate = (iso: string, isAr: boolean) =>
  new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));

/** Loads everything the overview shows; `null` when every source failed. */
async function fetchAccountSummary(): Promise<AccountSummary | null> {
  const results = await Promise.allSettled([
    apiClient.getOrders(),
    apiClient.getCabinOrders(),
    apiClient.getMyServiceRequests(),
    apiClient.getMyMaintenanceContracts(),
    apiClient.getWallet(),
    apiClient.getMyLoyalty(),
    // Feeds the open-projects count on the projects menu row only (ORDERED
    // projects are not counted as active orders — no delivery status).
    apiClient.getProjects(),
  ]);
  if (results.every((r) => r.status === "rejected")) return null;
  const [orders, cabins, services, contracts, wallet, loyalty, projects] = results.map(
    (r) => (r.status === "fulfilled" ? r.value : undefined),
  );
  const rawBalance = (wallet as { balance?: unknown } | undefined)?.balance;
  const balance = rawBalance == null ? NaN : Number(rawBalance);
  return summarizeAccount({
    orders: [...list(orders), ...list(cabins)],
    serviceRequests: list(services),
    contracts: list<Status & { visits?: MaintenanceVisit[] | null }>(contracts),
    projects: list(projects),
    wallet: Number.isFinite(balance) ? { balance } : null,
    loyalty:
      (loyalty as { enabled?: boolean; tier?: string | null } | undefined) ??
      null,
  });
}

/** Count shown on each mobile menu row (rows without data show none). */
const rowCounts = (s: AccountSummary): Record<string, number> => ({
  orders: s.activeOrders,
  projects: s.openProjects,
  services: s.openServiceRequests + s.activeContracts,
});

export default function AccountOverviewPage() {
  const { ready, user } = useRequireAuth();
  const { locale } = useI18n();
  const tierName = useLoyaltyTierName();
  const isAr = locale === "ar";
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [failed, setFailed] = useState(false);

  // State is only set from the promise callback, never synchronously in the
  // effect. The first load starts from the initial (null / false) state; a
  // retry resets it in the click handler before loading again.
  const load = useCallback(() => {
    void fetchAccountSummary().then((next) => {
      if (next) setSummary(next);
      else setFailed(true);
    });
  }, []);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  // PageContainer pads the page when it renders bare (pre-mount / signed out);
  // inside AccountShell its padding is neutralised so nothing doubles.
  if (!ready)
    return (
      <PageContainer>
        <ListPageSkeleton />
      </PageContainer>
    );

  const tiles = summary
    ? [
        {
          href: "/orders",
          icon: <Package />,
          label: isAr ? "طلبات جارية" : "Active orders",
          value: summary.activeOrders,
        },
        {
          href: "/service-requests",
          icon: <Wrench />,
          label: isAr ? "طلبات خدمة مفتوحة" : "Open service requests",
          value: summary.openServiceRequests,
        },
        {
          href: "/maintenance",
          icon: <ShieldCheck />,
          label: isAr ? "عقود صيانة سارية" : "Active contracts",
          value: summary.activeContracts,
        },
        ...(summary.walletBalance !== null
          ? [
              {
                href: "/wallet",
                icon: <Wallet />,
                label: isAr ? "رصيد المحفظة" : "Wallet balance",
                value: formatCurrency(summary.walletBalance, locale),
              },
            ]
          : []),
      ]
    : [];

  return (
    <PageContainer>
      <div className="space-y-6 md:space-y-8">
        <PageHeader
          className="mb-0 md:mb-0"
          title={
            isAr
              ? `أهلاً، ${user?.name ?? ""}`
              : `Welcome, ${user?.name ?? ""}`
          }
          description={
            summary?.tierName ? (
              <>
                {isAr ? "مستوى المكافآت: " : "Rewards tier: "}
                <Link
                  href="/rewards"
                  className="font-medium text-foreground hover:underline"
                >
                  {tierName(
                    summary.tierName as Parameters<typeof tierName>[0],
                  ) || summary.tierName}
                </Link>
              </>
            ) : undefined
          }
        />

        {failed ? (
          <ErrorState
            onRetry={() => {
              setFailed(false);
              setSummary(null);
              load();
            }}
          />
        ) : !summary ? (
          <CardGridSkeleton
            count={4}
            media={false}
            className="md:grid-cols-2 md:gap-3 lg:grid-cols-4 lg:gap-4"
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {tiles.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Stat
                  label={s.label}
                  value={s.value}
                  icon={s.icon}
                  className="h-full transition-colors hover:border-primary/40"
                />
              </Link>
            ))}
          </div>
        )}

        {summary?.nextMaintenanceVisit ? (
          <Link
            href="/maintenance"
            className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="flex items-center gap-4 p-4 transition-colors hover:border-primary/40">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                <CalendarClock className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-small text-muted-foreground">
                  {isAr ? "زيارة الصيانة الجاية" : "Next maintenance visit"}
                </span>
                <span className="block text-body font-semibold text-foreground">
                  {formatVisitDate(summary.nextMaintenanceVisit, isAr)}
                </span>
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                aria-hidden
              />
            </Card>
          </Link>
        ) : null}

        <nav
          aria-label={isAr ? "أقسام حسابي" : "Account sections"}
          className="lg:hidden"
        >
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
            {ACCOUNT_NAV.filter((i) => i.id !== "overview").map((item) => {
              const Icon = ACCOUNT_ICONS[item.icon];
              const count = summary ? rowCounts(summary)[item.id] ?? 0 : 0;
              const balance =
                item.id === "wallet" && summary?.walletBalance != null
                  ? formatCurrency(summary.walletBalance, locale)
                  : null;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="flex h-14 items-center gap-3 px-4 text-body font-medium text-foreground hover:bg-muted"
                  >
                    <Icon
                      className="h-5 w-5 text-muted-foreground"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {pick(item.label, locale)}
                    </span>
                    {count > 0 ? (
                      <Badge variant="secondary" className="tabular-nums">
                        {count}
                        <span className="sr-only">
                          {item.id === "projects"
                            ? isAr
                              ? " مفتوحة"
                              : " open"
                            : isAr
                              ? " جاري"
                              : " in progress"}
                        </span>
                      </Badge>
                    ) : balance ? (
                      <span className="text-small tabular-nums text-muted-foreground">
                        {balance}
                      </span>
                    ) : null}
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground rtl:rotate-180"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <section className="space-y-3">
          <h2 className="text-h3 text-foreground">
            {isAr ? "إجراءات سريعة" : "Quick actions"}
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild variant="electric" size="touch">
              <Link href="/services/book">
                {isAr ? "احجز معاينة" : "Book an inspection"}
              </Link>
            </Button>
            <Button asChild variant="outline" size="touch">
              <Link href="/projects/new">
                {isAr ? "اطلب عرض سعر لمشروع" : "Request a project quote"}
              </Link>
            </Button>
            <Button asChild variant="ghost" size="touch">
              <Link href="/categories">
                {isAr ? "تصفح قطع الغيار" : "Browse spare parts"}
              </Link>
            </Button>
          </div>
        </section>
      </div>
    </PageContainer>
  );
}
