"use client";

/**
 * «المؤشرات» — usage tracking dashboard (docs/ANALYTICS.md).
 *  - North-star: confirmed deals per week = «اشتريت» (open + used market) +
 *    «اتفقت» (services), from the deal answers themselves (weeks start Saturday).
 *  - Funnel per market: request → offer → contact reveal → deal, from the
 *    server-side analytics events in the date range.
 *  - Active users per surface (apps + web), from client events.
 *  - The counting start: trial activity before it is kept but not added up.
 * API: GET /admin/metrics?from&to&countryCode&all, POST /admin/metrics/restart.
 */

import { useState } from "react";
import { Activity, CalendarRange, Handshake, RotateCcw, TrendingUp } from "lucide-react";
import { toast } from "react-hot-toast";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section, StatCard, useConfirm } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { CHART_AXIS, CHART_COLORS, CHART_GRID } from "@/lib/chart-colors";
import { apiErrorText } from "@/lib/i18n";
import { isoDay, percentText } from "@/lib/market";
import { SURFACE_AR, metricsAdmin, type MetricsOverview } from "@/lib/metrics";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", timeZone: "UTC" });

/** Fixed order: the colour follows the market, never its rank. */
const DEAL_SERIES = [
  { key: "open", label: "السوق المفتوح", color: CHART_COLORS[0] },
  { key: "used", label: "سوق المستعمل", color: CHART_COLORS[1] },
  { key: "services", label: "الخدمات", color: CHART_COLORS[2] },
] as const;

function NorthStar({ ns }: { ns: MetricsOverview["northStar"] }) {
  const last = ns.lastFullWeek;
  const data = ns.series.map((w) => ({ ...w, week: shortDay(w.weekStart) }));
  return (
    <Section title="مؤشر النجم الشمالي: الصفقات المؤكدة أسبوعيًا">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="آخر أسبوع مكتمل"
          value={last ? n(last.total) : "—"}
          hint={last ? `أسبوع ${shortDay(last.weekStart)} · التغيّر عن الأسبوع السابق: ${percentText(ns.changePct)}` : "لا يوجد أسبوع مكتمل في الفترة"}
          icon={<Handshake />}
          tone="success"
        />
        <StatCard label="هذا الأسبوع حتى الآن" value={ns.thisWeekSoFar ? n(ns.thisWeekSoFar.total) : "—"} icon={<CalendarRange />} />
        <StatCard label="متوسط الأسبوع في الفترة" value={n(ns.weeklyAverage)} icon={<TrendingUp />} />
        <StatCard label="إجمالي الفترة" value={n(ns.total)} hint="اشترى (مفتوح + مستعمل) + اتفق (خدمات)" icon={<Activity />} />
      </div>
      {ns.total === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">لا توجد صفقات مؤكدة في هذه الفترة بعد.</p>
      ) : (
        <div className="mt-4 h-72" role="img" aria-label="الصفقات المؤكدة لكل أسبوع حسب السوق">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid stroke={CHART_GRID} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="week" stroke={CHART_AXIS} tickLine={false} fontSize={12} />
              <YAxis stroke={CHART_AXIS} allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={32} orientation="right" />
              <Tooltip cursor={{ fill: "hsl(var(--muted))" }} formatter={(v: unknown, name: unknown) => [n(Number(v)), String(name)]} />
              <Legend />
              {DEAL_SERIES.map((s, i) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  stackId="deals"
                  fill={s.color}
                  stroke="hsl(var(--card))"
                  strokeWidth={2}
                  maxBarSize={40}
                  radius={i === DEAL_SERIES.length - 1 ? [4, 4, 0, 0] : 0}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">عرض الأرقام كجدول</summary>
        <Table className="mt-2 w-full text-sm">
          <TableHeader>
            <TableRow>
              <TableHead className="text-start">الأسبوع (يبدأ السبت)</TableHead>
              {DEAL_SERIES.map((s) => (
                <TableHead key={s.key} className="text-start">{s.label}</TableHead>
              ))}
              <TableHead className="text-start">الإجمالي</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ns.series.map((w) => (
              <TableRow key={w.weekStart}>
                <TableCell dir="ltr" className="text-start">{w.weekStart}</TableCell>
                <TableCell>{n(w.open)}</TableCell>
                <TableCell>{n(w.used)}</TableCell>
                <TableCell>{n(w.services)}</TableCell>
                <TableCell className="font-semibold">{n(w.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </Section>
  );
}

function Funnel({ f }: { f: MetricsOverview["funnels"][number] }) {
  const top = Math.max(1, ...f.steps.map((s) => s.count));
  return (
    <div className="rounded-lg border p-4">
      <h3 className="mb-3 font-semibold">{f.label}</h3>
      <ol className="space-y-2">
        {f.steps.map((s, i) => (
          <li key={s.key} className="text-sm">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span>{s.label}</span>
              <span className="tabular-nums">
                <span className="font-semibold">{n(s.count)}</span>
                {i > 0 ? <span className="ms-2 text-xs text-muted-foreground">({percentText(s.fromPrevious)} من الخطوة السابقة)</span> : null}
              </span>
            </div>
            <div className="h-2 rounded-full bg-muted" aria-hidden>
              <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(s.count ? 2 : 0, (s.count / top) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {f.steps.length > 1 ? (
        <p className="mt-3 text-xs text-muted-foreground">
          التحويل الكلي: {percentText(f.steps[f.steps.length - 1].fromFirst)}
        </p>
      ) : null}
    </div>
  );
}

function ActiveUsers({ a }: { a: MetricsOverview["activeUsers"] }) {
  return (
    <Section title="المستخدمون النشطون حسب الواجهة" flush>
      <Table className="w-full text-sm">
        <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
          <TableRow>
            <TableHead className="p-3 text-start">الواجهة</TableHead>
            <TableHead className="p-3 text-start">مستخدمون نشطون</TableHead>
            <TableHead className="p-3 text-start">منهم مسجّلو الدخول</TableHead>
            <TableHead className="p-3 text-start">الأحداث</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.bySurface.map((s) => (
            <TableRow key={s.surface} className="border-t">
              <TableCell className="p-3">{SURFACE_AR[s.surface] ?? s.surface}</TableCell>
              <TableCell className="p-3 font-semibold tabular-nums">{n(s.users)}</TableCell>
              <TableCell className="p-3 tabular-nums">{n(s.signedIn)}</TableCell>
              <TableCell className="p-3 tabular-nums">{n(s.events)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="p-3 text-xs text-muted-foreground">
        المستخدم النشط = حساب مسجّل أو زائر بدون حساب فتح صفحة واحدة على الأقل في الفترة. لا تُحسب زيارات محركات البحث والبرامج الآلية، ولا تُسجَّل أرقام هواتف ولا بريد ولا نصوص بحث.
      </p>
    </Section>
  );
}

export default function MetricsPage() {
  const countries = useCountries();
  const [from, setFrom] = useState(isoDay(83));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const [showOld, setShowOld] = useState(false);
  const data = useAsync(
    () => metricsAdmin.overview({ from, to, countryCode: countryCode || undefined, all: showOld ? "1" : undefined }),
    [from, to, countryCode, showOld],
  );
  const { confirm, confirmDialog } = useConfirm();
  const countFrom = data.data?.countFrom ?? null;

  const restart = async () => {
    const { confirmed } = await confirm({
      title: "بدء العدّ من الآن؟",
      description: "تبدأ كل الأرقام في هذه الصفحة من صفر. لا يُحذف شيء، ويمكنك عرض الأرقام السابقة في أي وقت.",
      confirmLabel: "ابدأ من الآن",
    });
    if (!confirmed) return;
    try {
      await metricsAdmin.restart();
      setShowOld(false);
      data.reload();
      toast.success("بدأ العدّ من الآن");
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="المؤشرات"
        description="الصفقات المؤكدة أسبوعيًا (مؤشر النجم الشمالي)، ومسار كل سوق من الطلب حتى الصفقة، والمستخدمون النشطون في كل واجهة."
        actions={
          <Button variant="outline" onClick={() => void restart()}>
            <RotateCcw aria-hidden="true" />
            ابدأ العدّ من الآن
          </Button>
        }
      />
      {confirmDialog}

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="metrics-from">من</Label>
          <Input id="metrics-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="metrics-to">إلى</Label>
          <Input id="metrics-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="metrics-country">الدولة</Label>
          <CountrySelect id="metrics-country" value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" className="h-12" />
        </div>
      </div>

      {countFrom ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>
            {showOld ? "تعرض الأرقام كل ما سُجّل، ومنه ما قبل بدء العدّ في " : "العدّ بدأ "}
            <DateText value={countFrom} withTime className="font-medium text-foreground" />
          </span>
          <Button variant="link" className="min-h-11 px-0" onClick={() => setShowOld((v) => !v)}>
            {showOld ? "اعرض من بداية العدّ" : "اعرض الأرقام السابقة أيضًا"}
          </Button>
        </p>
      ) : null}

      {data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <LoadingState variant="detail" />
      ) : (
        <>
          <NorthStar ns={data.data.northStar} />
          <Section title="مسار كل سوق: طلب ← عرض ← تواصل ← صفقة">
            {data.data.funnels.every((f) => f.steps.every((s) => s.count === 0)) ? (
              <EmptyState title="لا يوجد نشاط في هذه الفترة بعد" description="تظهر الأرقام هنا مع أول زيارة أو طلب." />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.data.funnels.map((f) => (
                  <Funnel key={f.market} f={f} />
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              الأرقام نشاط داخل الفترة (وليست متابعة لنفس الطلبات)، لذا قد يتجاوز التحويل 100% في فترة قصيرة.
            </p>
          </Section>
          <ActiveUsers a={data.data.activeUsers} />
        </>
      )}
    </div>
  );
}
