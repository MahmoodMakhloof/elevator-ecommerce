"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useState } from "react";
import Link from "next/link";
import { Activity, Banknote, Clock, Eye, MessageSquareReply, Percent, Star, ThumbsDown, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateText, ErrorState, LoadingState, PageHeader, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiClient } from "@/lib/api/client";
import { durationText, flag, isoDay, percentText } from "@/lib/market";
import { useAsync } from "@/lib/use-async";
import { marketCompleteAdmin } from "@/lib/market-complete";
import { RatingStars } from "@/components/ui/rating-stars";

interface Kpis {
  window: { from: string; to: string; days: number; countryCode: string | null };
  requests: {
    total: number;
    withOffer: number;
    withOfferPct: number | null;
    withReveal: number;
    revealRatePct: number | null;
    hidden: number;
    medianFirstOfferMinutes: number | null;
  };
  perDay: { countries: string[]; days: Array<{ day: string; total: number; byCountry: Record<string, number> }> };
  byCategory: Array<{ categoryId: string | null; name: string | null; requests: number; withOfferPct: number | null }>;
  ratings: { count: number; average: number | null; hidden: number };
  traderResponse: { dispatches: number; seenPct: number | null; responseRatePct: number | null; declinedPct: number | null };
  topTraders: Array<{
    trader: { id: string; companyName: string | null; countryCode?: string; rating?: number; isVerified?: boolean };
    offers: number;
    reveals: number;
    received: number;
    responseRatePct: number | null;
  }>;
  stale: {
    count: number;
    items: Array<{
      id: string;
      reference: string;
      title: string;
      countryCode: string;
      createdAt: string;
      redispatchedAt: string | null;
      category: { name: string; nameAr: string | null } | null;
      _count: { dispatches: number };
    }>;
  };
}

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");

/** Health of the open market for a date range and a country. */
export default function MarketDashboardPage() {
  const countries = useCountries();
  const [from, setFrom] = useState(isoDay(29));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const { data, error, loading, reload } = useAsync(
    () => apiClient.getMarketKpis({ from, to, countryCode: countryCode || undefined }) as Promise<Kpis>,
    [from, to, countryCode],
  );
  // Deal confirmation (COMPLETE-MARKET): GMV and conversion for the same window.
  const deals = useAsync(() => marketCompleteAdmin.dealKpis({ from, to, countryCode: countryCode || undefined }), [from, to, countryCode]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="مؤشرات السوق المفتوح"
        description="الطلبات والعروض والتواصل والتقييمات وتجاوب التجار، حسب الفترة والدولة."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/part-requests/declines">
              <ThumbsDown aria-hidden="true" />
              أسباب اعتذار التجار
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="kpi-from">من</Label>
          <Input id="kpi-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-to">إلى</Label>
          <Input id="kpi-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="kpi-country">الدولة</Label>
          <CountrySelect id="kpi-country" value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" />
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingState variant="detail" />
      ) : (
        <div className="space-y-5" aria-busy={loading}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard label="الطلبات" value={n(data.requests.total)} hint={`${data.window.days} يوم`} icon={<Zap />} />
            <StatCard
              label="وصلها عرض واحد على الأقل"
              value={percentText(data.requests.withOfferPct)}
              hint={`${n(data.requests.withOffer)} طلب`}
              icon={<MessageSquareReply />}
              tone="success"
            />
            <StatCard label="متوسط (وسيط) زمن أول عرض" value={durationText(data.requests.medianFirstOfferMinutes)} icon={<Clock />} />
            <StatCard
              label="نسبة التواصل"
              value={percentText(data.requests.revealRatePct)}
              hint={`${n(data.requests.withReveal)} طلب تواصل فيه العميل مع تاجر`}
              icon={<Eye />}
            />
            <StatCard
              label="التقييمات"
              value={data.ratings.average === null ? "—" : `${data.ratings.average.toLocaleString("ar-EG-u-nu-latn")} / 5`}
              hint={`${n(data.ratings.count)} تقييم${data.ratings.hidden ? ` · ${n(data.ratings.hidden)} مخفي` : ""}`}
              icon={<Star />}
            />
            <StatCard
              label="تجاوب التجار"
              value={percentText(data.traderResponse.responseRatePct)}
              hint={`فتح ${percentText(data.traderResponse.seenPct)} · اعتذر ${percentText(data.traderResponse.declinedPct)} من ${n(data.traderResponse.dispatches)} إرسال`}
              icon={<Activity />}
            />
          </div>

          {deals.data && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                label="قيمة الصفقات المؤكدة (تقديري)"
                value={deals.data.open.gmv.length ? deals.data.open.gmv.map((g) => `${g.amount.toLocaleString("ar-EG-u-nu-latn")} ${g.currency}`).join(" · ") : "—"}
                hint={`${n(deals.data.open.byOutcome.BOUGHT ?? 0)} صفقة مؤكدة`}
                icon={<Banknote />}
                tone="success"
                href="/dashboard/market-deals"
              />
              <StatCard
                label="التحويل (اشترى من تاجر ÷ الطلبات التي تواصل فيها العميل)"
                value={percentText(deals.data.open.conversionOfRevealedPct)}
                hint={`أجاب ${percentText(deals.data.open.answerRatePct)} على «هل اشتريت؟»`}
                icon={<Percent />}
                href="/dashboard/market-deals"
              />
            </div>
          )}

          <Section title="الطلبات يوميًا" description="عدد الطلبات المنشورة كل يوم. مرّر المؤشر على العمود لمعرفة التفاصيل.">
            <DailyBars days={data.perDay.days} />
            {data.perDay.countries.length > 1 && <CountryTable days={data.perDay.days} countries={data.perDay.countries} />}
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="حسب القسم" flush>
              <Table className="w-full text-sm">
                <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                  <TableRow>
                    <TableHead className="p-3 text-start">القسم</TableHead>
                    <TableHead className="p-3 text-start">الطلبات</TableHead>
                    <TableHead className="p-3 text-start">وصلها عرض</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byCategory.map((c) => (
                    <TableRow key={c.categoryId ?? "none"} className="border-t">
                      <TableCell className="p-3">{c.name ?? "بدون قسم"}</TableCell>
                      <TableCell className="p-3">{n(c.requests)}</TableCell>
                      <TableCell className={`p-3 ${c.withOfferPct !== null && c.withOfferPct < 50 ? "font-semibold text-warning-text" : ""}`}>{percentText(c.withOfferPct)}</TableCell>
                    </TableRow>
                  ))}
                  {!data.byCategory.length && (
                    <TableRow><TableCell colSpan={3} className="p-3 text-muted-foreground">لا توجد طلبات في هذه الفترة.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </Section>

            <Section title="أفضل التجار" description="الأكثر تواصلًا من العملاء ثم الأكثر عروضًا." flush>
              <Table className="w-full text-sm">
                <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                  <TableRow>
                    <TableHead className="p-3 text-start">التاجر</TableHead>
                    <TableHead className="p-3 text-start">عروض</TableHead>
                    <TableHead className="p-3 text-start">تواصل</TableHead>
                    <TableHead className="p-3 text-start">تجاوب</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topTraders.map((t) => (
                    <TableRow key={t.trader.id} className="border-t">
                      <TableCell className="p-3">
                        <Link href={`/dashboard/traders/${t.trader.id}`} className="font-medium hover:underline">
                          {t.trader.companyName ?? "—"}
                        </Link>{" "}
                        {flag(t.trader.countryCode)}
                        {t.trader.rating ? <RatingStars compact value={t.trader.rating} className="ms-1 text-xs text-muted-foreground" /> : null}
                      </TableCell>
                      <TableCell className="p-3">{n(t.offers)}</TableCell>
                      <TableCell className="p-3">{n(t.reveals)}</TableCell>
                      <TableCell className="p-3">{percentText(t.responseRatePct)}</TableCell>
                    </TableRow>
                  ))}
                  {!data.topTraders.length && (
                    <TableRow><TableCell colSpan={4} className="p-3 text-muted-foreground">لا توجد عروض في هذه الفترة.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </Section>
          </div>

          <Section
            title={`طلبات بلا عروض منذ أكثر من ساعتين (${n(data.stale.count)})`}
            description="مفتوحة وظاهرة. افتح الطلب لإعادة إرساله أو دعوة تجار بعينهم."
            actions={<Link href="/dashboard/part-requests" className="text-sm text-primary hover:underline">كل الطلبات بدون عروض</Link>}
            flush
          >
            <ul className="divide-y">
              {data.stale.items.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div>
                    <Link href={`/dashboard/part-requests/${r.id}`} className="font-semibold hover:underline">{r.title}</Link>
                    <div className="text-xs text-muted-foreground">
                      {r.reference} · {flag(r.countryCode)} · {r.category ? r.category.nameAr || r.category.name : "بدون قسم"} · <DateText value={r.createdAt} relative />
                    </div>
                  </div>
                  <span className={`text-xs ${r._count.dispatches === 0 ? "font-semibold text-warning-text" : "text-muted-foreground"}`}>
                    أُرسل إلى {n(r._count.dispatches)} تاجر{r.redispatchedAt ? " · أُعيد إرساله" : ""}
                  </span>
                </li>
              ))}
              {!data.stale.items.length && <li className="p-3 text-sm text-muted-foreground">لا توجد طلبات متأخرة.</li>}
            </ul>
          </Section>
        </div>
      )}
    </div>
  );
}

/** One series (requests per day): thin columns, rounded tops, native hover title, and an sr-only table. */
function DailyBars({ days }: { days: Kpis["perDay"]["days"] }) {
  const max = Math.max(1, ...days.map((d) => d.total));
  return (
    <figure>
      <div className="flex h-40 items-end gap-0.5 border-b border-border" role="img" aria-label="الطلبات يوميًا">
        {days.map((d) => (
          <div
            key={d.day}
            title={`${d.day}: ${n(d.total)} طلب`}
            className="group flex h-full min-w-0 flex-1 items-end"
          >
            <div
              className="w-full rounded-t bg-primary/80 transition-colors group-hover:bg-primary"
              style={{ height: `${(d.total / max) * 100}%`, minHeight: d.total ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      <figcaption className="mt-1 flex justify-between text-xs text-muted-foreground" dir="ltr">
        <span>{days[0]?.day}</span>
        <span>max {n(max)}</span>
        <span>{days[days.length - 1]?.day}</span>
      </figcaption>
      <Table className="sr-only">
        <TableBody>
          {days.map((d) => (
            <TableRow key={d.day}><TableCell>{d.day}</TableCell><TableCell>{d.total}</TableCell></TableRow>
          ))}
        </TableBody>
      </Table>
    </figure>
  );
}

/** Totals per country over the window (a table, not more colours). */
function CountryTable({ days, countries }: { days: Kpis["perDay"]["days"]; countries: string[] }) {
  const totals = countries
    .map((c) => ({ c, total: days.reduce((sum, d) => sum + (d.byCountry[c] ?? 0), 0) }))
    .sort((a, b) => b.total - a.total);
  return (
    <div className="mt-4 flex flex-wrap gap-2 text-sm">
      {totals.map(({ c, total }) => (
        <span key={c} className="rounded-full border px-3 py-1">
          {c}: <span className="font-semibold">{n(total)}</span>
        </span>
      ))}
    </div>
  );
}
