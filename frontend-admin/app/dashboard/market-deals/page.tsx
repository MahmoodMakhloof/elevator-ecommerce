"use client";

/**
 * COMPLETE-MARKET — deal confirmation («هل اشتريت؟ ممّن؟ وبكم تقريبًا؟»): GMV
 * (self-reported amounts), conversion and answer rate for the open market and
 * the used market, and every answer, newest first.
 * API: GET /admin/market/deals/kpis, GET /admin/market/deals.
 */

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Banknote, MessageCircleQuestion, Percent } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { flag, isoDay, money, percentText } from "@/lib/market";
import { DEAL_OUTCOME_AR, marketCompleteAdmin, type DealKpiBlock } from "@/lib/market-complete";
import { useAsync } from "@/lib/use-async";
import { TraderReportCell } from "@/components/market/trader-report-cell";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");

function KpiRow({ title, k, revealedLabel }: { title: string; k: DealKpiBlock; revealedLabel: string }) {
  return (
    <Section title={title}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="قيمة الصفقات المؤكدة (GMV تقديري)"
          value={k.gmv.length ? k.gmv.map((g) => money(g.amount, g.currency)).join(" · ") : "—"}
          hint={k.gmv.length ? k.gmv.map((g) => `${n(g.deals)} صفقة، ${n(g.withAmount)} بمبلغ`).join(" · ") : "لا صفقات مؤكدة في الفترة"}
          icon={<Banknote />}
          tone="success"
        />
        <StatCard label="التحويل (اشترى ÷ الإجابات)" value={percentText(k.conversionPct)} hint={`${n(k.byOutcome.BOUGHT ?? 0)} من ${n(k.answered)} إجابة`} icon={<Percent />} />
        <StatCard label={`التحويل (اشترى ÷ ${revealedLabel})`} value={percentText(k.conversionOfRevealedPct)} icon={<BadgeCheck />} />
        <StatCard label="نسبة الإجابة على السؤال" value={percentText(k.answerRatePct)} hint={`${n(k.answered)} إجابة`} icon={<MessageCircleQuestion />} />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {Object.entries(k.byOutcome)
          .map(([o, c]) => `${DEAL_OUTCOME_AR[o] ?? o}: ${n(c)}`)
          .join(" · ")}
      </p>
    </Section>
  );
}

export default function MarketDealsPage() {
  const countries = useCountries();
  const [from, setFrom] = useState(isoDay(29));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const [market, setMarket] = useState("");
  const [outcome, setOutcome] = useState("");
  const [page, setPage] = useState(1);
  const kpis = useAsync(() => marketCompleteAdmin.dealKpis({ from, to, countryCode: countryCode || undefined }), [from, to, countryCode]);
  const list = useAsync(
    () => marketCompleteAdmin.deals({ market: market || undefined, outcome: outcome || undefined, countryCode: countryCode || undefined, page, limit: 30 }),
    [market, outcome, countryCode, page],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="الصفقات المؤكدة"
        description="بعد التواصل يُسأل العميل: هل اشتريت؟ ممّن؟ وبكم تقريبًا؟ ويُسأل التاجر في السوق المفتوح: هل تمّ البيع؟ المبالغ يذكرها كل طرف بنفسه، فهي تقديرية."
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="deal-from">من</Label>
          <Input id="deal-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="deal-to">إلى</Label>
          <Input id="deal-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="deal-country">الدولة</Label>
          <CountrySelect id="deal-country" value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" />
        </div>
      </div>

      {kpis.error ? (
        <ErrorState error={kpis.error} onRetry={kpis.reload} />
      ) : !kpis.data ? (
        <LoadingState variant="detail" />
      ) : (
        <div className="grid gap-5">
          <KpiRow title="السوق المفتوح" k={kpis.data.open} revealedLabel="الطلبات التي تواصل فيها العميل" />
          <KpiRow title="سوق المستعمل" k={kpis.data.used} revealedLabel="الإعلانات التي تواصل معها مشترٍ" />
        </div>
      )}

      <Section title="الإجابات" flush>
        <div className="flex flex-wrap gap-3 p-3">
          <FilterTabs
            value={market}
            onChange={(v) => { setMarket(v); setPage(1); }}
            options={[
              { value: "", label: "الكل" },
              { value: "OPEN", label: "السوق المفتوح" },
              { value: "USED", label: "سوق المستعمل" },
            ]}
          />
          <FilterTabs
            value={outcome}
            onChange={(v) => { setOutcome(v); setPage(1); }}
            options={[{ value: "", label: "كل الإجابات" }, ...Object.entries(DEAL_OUTCOME_AR).map(([value, label]) => ({ value, label }))]}
          />
        </div>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <LoadingState variant="table" />
        ) : !list.data.items.length ? (
          <EmptyState title="لا توجد إجابات بعد" />
        ) : (
          <>
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">التاريخ</TableHead>
                  <TableHead className="p-3 text-start">الطلب / الإعلان</TableHead>
                  <TableHead className="p-3 text-start">إجابة العميل</TableHead>
                  <TableHead className="p-3 text-start">التاجر</TableHead>
                  <TableHead className="p-3 text-start">المبلغ</TableHead>
                  <TableHead className="p-3 text-start">تقرير التاجر</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.items.map((d) => (
                  <TableRow key={d.id} className="border-t">
                    <TableCell className="p-3">
                      <DateText value={d.answeredAt} withTime />
                    </TableCell>
                    <TableCell className="p-3">
                      {flag(d.countryCode)}{" "}
                      {d.request ? (
                        <Link className="hover:underline" href={`/dashboard/part-requests/${d.request.id}`}>
                          {d.request.reference} — {d.request.title}
                        </Link>
                      ) : d.listing ? (
                        <Link className="hover:underline" href={`/dashboard/used-market/${d.listing.id}`}>
                          {d.listing.reference} — {d.listing.title}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="p-3">
                      {DEAL_OUTCOME_AR[d.outcome] ?? d.outcome}
                      {d.outcome === "BOUGHT_ELSEWHERE" && d.sellerName && (
                        <span className="block text-xs text-muted-foreground">من: {d.sellerName}</span>
                      )}
                    </TableCell>
                    <TableCell className="p-3">
                      {d.trader ? (
                        <Link className="hover:underline" href={`/dashboard/traders/${d.trader.id}`}>
                          {d.trader.companyName}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="p-3">{d.amount != null ? money(d.amount, d.currency ?? "EGP") : "—"}</TableCell>
                    <TableCell className="p-3 text-sm">
                      {d.market === "OPEN" && d.request ? (
                        <TraderReportCell requestId={d.request.id} traderId={d.traderId} customerOutcome={d.outcome} currency={d.currency} listReport={d.traderReport} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} />
          </>
        )}
      </Section>
    </div>
  );
}
