"use client";

/**
 * «الصفقات المؤكدة» across every off-platform market in one place: open
 * market purchases, used-market purchases, services hires and awarded
 * tenders. Montra is not a party to these deals; amounts are what one side
 * reported (or the winning bid for a tender) and stay in their own currency.
 * API: GET /admin/deals (backend/src/admin/admin-deals.service.ts).
 * The per-market detail (answer rate, conversion) stays on /market-deals and
 * the services KPIs page.
 */

import { ADMIN_LOCALE } from "@/lib/i18n";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Banknote, Gavel, HandCoins, Recycle, Wrench, Zap } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiClient } from "@/lib/api/client";
import { flag, isoDay, money } from "@/lib/market";
import { useAsync } from "@/lib/use-async";
import { TraderReportCell, type ListTraderReport } from "@/components/market/trader-report-cell";

type DealMarket = "MARKET" | "USED" | "SERVICES" | "TENDERS";

interface ConfirmedDeal {
  market: DealMarket;
  id: string;
  at: string;
  countryCode: string | null;
  amount: number | null;
  currency: string | null;
  counterparty: string | null;
  href: string | null;
  /** MARKET rows: the named trader's «هل تمت الصفقة؟» answer, or null. */
  traderReport?: ListTraderReport | null;
}

interface MarketTotals {
  count: number;
  withAmount: number;
  amounts: Record<string, number>;
}

interface DealsResponse {
  items: ConfirmedDeal[];
  total: number;
  page: number;
  limit: number;
  totals: Record<DealMarket, MarketTotals>;
}

const PAGE_SIZE = 30;

/** Open-market rows link to their request: its id is where the trader's own report lives. */
const marketRequestId = (d: ConfirmedDeal) =>
  d.market === "MARKET" && d.href?.startsWith("/dashboard/part-requests/") ? d.href.slice("/dashboard/part-requests/".length) || null : null;

const MARKETS: Array<{ key: DealMarket; label: string; what: string; icon: ReactNode; detail?: string }> = [
  { key: "MARKET", label: "السوق المفتوح", what: "أكّد العميل الشراء من تاجر", icon: <Zap />, detail: "/dashboard/market-deals" },
  { key: "USED", label: "سوق المستعمل", what: "أكّد المشتري الشراء من البائع", icon: <Recycle />, detail: "/dashboard/market-deals" },
  { key: "SERVICES", label: "الخدمات", what: "أكّد العميل الاتفاق مع فني أو شركة", icon: <Wrench />, detail: "/dashboard/providers/settings" },
  { key: "TENDERS", label: "المناقصات", what: "مناقصة تمت ترسيتها (قيمة العطاء الفائز)", icon: <Gavel />, detail: "/dashboard/tenders" },
];
const LABEL: Record<DealMarket, string> = { MARKET: "السوق المفتوح", USED: "سوق المستعمل", SERVICES: "الخدمات", TENDERS: "المناقصات" };

const n = (v: number) => v.toLocaleString(ADMIN_LOCALE);
const amountsText = (a: Record<string, number>) =>
  Object.entries(a)
    .map(([currency, amount]) => money(amount, currency))
    .join(" · ");

export default function ConfirmedDealsPage() {
  const countries = useCountries();
  const [from, setFrom] = useState(isoDay(29));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const [market, setMarket] = useState<"" | DealMarket>("");
  const [page, setPage] = useState(1);

  // `to` is a day the admin picked: include all of it (the API's `to` is exclusive).
  const toExclusive = new Date(new Date(`${to}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
  const list = useAsync(
    async () =>
      (await apiClient.get("/admin/deals", {
        params: { from, to: toExclusive, countryCode: countryCode || undefined, market: market || undefined, page, limit: PAGE_SIZE },
      })) as DealsResponse,
    [from, toExclusive, countryCode, market, page],
  );

  const reset = () => setPage(1);

  return (
    <div className="space-y-5">
      <PageHeader
        title="الصفقات المؤكدة"
        description="كل صفقة تمت خارج المنصة بعد التواصل عبر مونترا، في الأسواق الأربعة. المبالغ يذكرها أحد الطرفين بنفسه، فهي تقديرية، وتُعرض بعملة كل دولة."
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="deals-from">من</Label>
          <Input id="deals-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); reset(); } }} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="deals-to">إلى</Label>
          <Input id="deals-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => { if (e.target.value) { setTo(e.target.value); reset(); } }} className="w-44" />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="deals-country">الدولة</Label>
          <CountrySelect id="deals-country" value={countryCode} onChange={(v) => { setCountryCode(v); reset(); }} countries={countries} emptyLabel="كل الدول" />
        </div>
      </div>

      {list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="detail" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MARKETS.map((m) => {
              const t = list.data!.totals[m.key];
              return (
                <StatCard
                  key={m.key}
                  label={m.label}
                  value={t ? n(t.count) : "—"}
                  hint={t && Object.keys(t.amounts).length ? `${amountsText(t.amounts)} (${n(t.withAmount)} بمبلغ)` : m.what}
                  icon={m.icon}
                  tone={t && t.count > 0 ? "success" : undefined}
                />
              );
            })}
          </div>

          <Section title="الصفقات" flush>
            <div className="flex flex-wrap items-center justify-between gap-3 p-3">
              <FilterTabs
                value={market}
                onChange={(v) => { setMarket(v as "" | DealMarket); reset(); }}
                ariaLabel="تصفية الصفقات حسب السوق"
                options={[{ value: "", label: "كل الأسواق" }, ...MARKETS.map((m) => ({ value: m.key, label: m.label }))]}
              />
              {market && MARKETS.find((m) => m.key === market)?.detail ? (
                <Link className="text-sm text-primary hover:underline" href={MARKETS.find((m) => m.key === market)!.detail!}>
                  تفاصيل {LABEL[market]}
                </Link>
              ) : null}
            </div>
            {!list.data.items.length ? (
              <EmptyState
                icon={<HandCoins />}
                title="لا توجد صفقات مؤكدة في هذه الفترة"
                description="تظهر الصفقة هنا عندما يؤكد العميل الشراء أو الاتفاق، أو عند ترسية مناقصة."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table className="w-full text-sm">
                    <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                      <TableRow>
                        <TableHead className="p-3 text-start">التاريخ</TableHead>
                        <TableHead className="p-3 text-start">السوق</TableHead>
                        <TableHead className="p-3 text-start">الطرف الآخر</TableHead>
                        <TableHead className="p-3 text-start">المبلغ</TableHead>
                        <TableHead className="p-3 text-start">تقرير التاجر</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {list.data.items.map((d) => (
                        <TableRow key={`${d.market}-${d.id}`} className="border-t">
                          <TableCell className="p-3 whitespace-nowrap">
                            <DateText value={d.at} withTime />
                          </TableCell>
                          <TableCell className="p-3 whitespace-nowrap">
                            {flag(d.countryCode)} {LABEL[d.market] ?? d.market}
                          </TableCell>
                          <TableCell className="p-3">
                            {d.href ? (
                              <Link className="hover:underline" href={d.href}>
                                {d.counterparty ?? "عرض التفاصيل"}
                              </Link>
                            ) : (
                              d.counterparty ?? "—"
                            )}
                          </TableCell>
                          <TableCell className="p-3 whitespace-nowrap">
                            {d.amount != null && d.currency ? (
                              <span className="inline-flex items-center gap-1">
                                <Banknote className="size-3.5 text-muted-foreground" aria-hidden="true" />
                                {money(d.amount, d.currency)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">لم يُذكر</span>
                            )}
                          </TableCell>
                          <TableCell className="p-3 text-sm">
                            {marketRequestId(d) ? (
                              <TraderReportCell requestId={marketRequestId(d)!} customerOutcome="BOUGHT" currency={d.currency} listReport={d.traderReport} />
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onPageChange={setPage} />
              </>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
