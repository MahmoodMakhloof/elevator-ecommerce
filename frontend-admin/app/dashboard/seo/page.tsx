"use client";

/**
 * SEO — Google Search Console. Two reports: «الصفحات اللي بتجيب عملاء» (clicks per page next to the requests,
 * sign-ups and confirmed deals attributed to it) and «كلمات عندنا فيها ظهور ومالهاش صفحة كويسة».
 * The daily pull needs GSC_SERVICE_ACCOUNT_JSON + GSC_SITE_URL in the server env (docs/SEO_SEARCH_CONSOLE.md);
 * without them the page explains what is missing and nothing else breaks.
 * API: GET /admin/seo/search-console/{status,pages,gaps}, POST /sync.
 * Since 2026-12-21 also Google Analytics 4 (GET /admin/seo/analytics/overview): visits, channels,
 * landing pages and countries, read live (GA4_PROPERTY_ID + the same Google sign-in).
 */

import { useState } from "react";
import { Globe2, RefreshCw } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { CHANNEL_AR, GAP_REASON_AR, seoAdmin, type Ga4Breakdown, type GscStatus } from "@/lib/seo-admin";
import { isoDay, percentText } from "@/lib/market";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");
const dec = (v: number | null) => (v === null ? "—" : v.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 1 }));

function StatusBanner({ s, onSync, syncing }: { s: GscStatus; onSync: () => void; syncing: boolean }) {
  if (s.reason === "NOT_CONFIGURED") {
    return (
      <p role="status" className="rounded border border-warning/40 bg-warning/10 p-3 text-sm">
        الربط مع Google Search Console لسه مش متفعّل. محتاج <span dir="ltr">GSC_SITE_URL</span> (Variable) وطريقة دخول لجوجل: يا إما حساب خدمة
        (<span dir="ltr">GSC_SERVICE_ACCOUNT_JSON</span>)، يا إما حسابك نفسه (<span dir="ltr">GOOGLE_OAUTH_CLIENT_ID</span> و<span dir="ltr">GOOGLE_OAUTH_CLIENT_SECRET</span> و<span dir="ltr">GOOGLE_OAUTH_REFRESH_TOKEN</span>)،
        وبعدها اعمل نشر. الخطوات في <span dir="ltr">docs/SEO_SEARCH_CONSOLE.md</span>.
      </p>
    );
  }
  if (s.reason === "SWITCHED_OFF") {
    return <p role="status" className="rounded border bg-muted/40 p-3 text-sm">السحب اليومي مقفول من إعداد «سحب بيانات Google Search Console يوميًا».</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border bg-muted/30 p-3 text-sm">
      <span>
        الموقع: <span dir="ltr">{s.siteUrl}</span>
        {s.signIn && <> ({s.signIn === "OAUTH" ? "بحسابك على جوجل" : "بحساب خدمة"})</>} · آخر يوم اتسحب: {s.lastSyncedDay ?? "لسه"}
        {s.lastSyncedAt && <> (<DateText value={s.lastSyncedAt} />)</>} · {n(s.storedRows)} سطر متخزّن
      </span>
      <Button variant="outline" size="sm" onClick={onSync} disabled={syncing}>
        <RefreshCw aria-hidden="true" />
        اسحب آخر 30 يومًا
      </Button>
      {s.lastFailure && (
        <span role="alert" className="text-destructive">آخر سحب فشل ({s.lastFailure.day}): {s.lastFailure.message ?? "سبب غير معروف"}</span>
      )}
    </div>
  );
}

export default function SeoPage() {
  const [from, setFrom] = useState(isoDay(27));
  const [to, setTo] = useState(isoDay(0));
  const [syncing, setSyncing] = useState(false);
  const query = { from, to };
  const pages = useAsync(() => seoAdmin.pages(query), [from, to]);
  const gaps = useAsync(() => seoAdmin.gaps(query), [from, to]);

  async function sync() {
    setSyncing(true);
    try {
      const r = await seoAdmin.sync(30);
      if (r.ok) toast.success(`اتسحب ${n(r.days.length)} يوم`);
      else toast.error(r.message ?? "السحب ماكملش");
      pages.reload();
      gaps.reload();
    } catch {
      toast.error("مقدرناش نسحب البيانات");
    } finally {
      setSyncing(false);
    }
  }

  const status = pages.data?.status ?? gaps.data?.status;
  const hasData = !!status && status.storedRows > 0;

  return (
    <div className="space-y-5">
      <PageHeader title="بحث جوجل (SEO)" description="أنهي صفحات بتجيب عملاء فعلًا، وأنهي كلمات الناس بتدوّر بيها علينا ومفيش عندنا صفحة كويسة ليها." />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="s-from">من</Label>
          <Input id="s-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="s-to">إلى</Label>
          <Input id="s-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
      </div>

      <AnalyticsSection days={Math.max(7, Math.min(90, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1))} />

      {(pages.error || gaps.error) ? (
        <ErrorState error={pages.error ?? gaps.error} onRetry={() => { pages.reload(); gaps.reload(); }} />
      ) : !status ? (
        <LoadingState variant="detail" />
      ) : (
        <div className="space-y-5">
          <StatusBanner s={status} onSync={sync} syncing={syncing} />

          <Section title="الصفحات اللي بتجيب عملاء" description="النقرات والظهور من جوجل جنب الطلبات والتسجيلات والصفقات المؤكدة اللي جت من البحث المجاني وبدأت من نفس الصفحة." flush>
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">الصفحة</TableHead>
                  <TableHead className="p-3 text-start">نقرات</TableHead>
                  <TableHead className="p-3 text-start">ظهور</TableHead>
                  <TableHead className="p-3 text-start">الترتيب</TableHead>
                  <TableHead className="p-3 text-start">طلبات</TableHead>
                  <TableHead className="p-3 text-start">تسجيلات</TableHead>
                  <TableHead className="p-3 text-start">صفقات مؤكدة</TableHead>
                  <TableHead className="p-3 text-start">طلب لكل نقرة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(pages.data?.pages ?? []).map((r) => (
                  <TableRow key={r.page} className="border-t">
                    <TableCell className="p-3" dir="ltr">{r.page}</TableCell>
                    <TableCell className="p-3">{n(r.clicks)}</TableCell>
                    <TableCell className="p-3">{n(r.impressions)}</TableCell>
                    <TableCell className="p-3">{dec(r.position)}</TableCell>
                    <TableCell className="p-3">{n(r.requests)}</TableCell>
                    <TableCell className="p-3">{n(r.signups)}</TableCell>
                    <TableCell className="p-3">{n(r.deals)}</TableCell>
                    <TableCell className="p-3">{percentText(r.requestsPerClickPct)}</TableCell>
                  </TableRow>
                ))}
                {!pages.data?.pages.length && (
                  <TableRow><TableCell colSpan={8} className="p-3 text-muted-foreground">{hasData ? "مفيش صفحات في الفترة دي." : "مفيش بيانات لسه."}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Section>

          <Section
            title="كلمات عندنا فيها ظهور ومالهاش صفحة كويسة"
            description={gaps.data ? `ظهور ${n(gaps.data.thresholds.minImpressions)} أو أكتر، وأفضل صفحة عندنا ترتيبها أسوأ من ${n(gaps.data.thresholds.poorPosition)} أو نقرها أقل من ${dec(gaps.data.thresholds.lowCtrPct)}٪ أو الرئيسية هي الوحيدة اللي بتظهر.` : undefined}
            flush
          >
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">الكلمة</TableHead>
                  <TableHead className="p-3 text-start">ظهور</TableHead>
                  <TableHead className="p-3 text-start">نقرات</TableHead>
                  <TableHead className="p-3 text-start">نسبة النقر</TableHead>
                  <TableHead className="p-3 text-start">الترتيب</TableHead>
                  <TableHead className="p-3 text-start">أفضل صفحة عندنا</TableHead>
                  <TableHead className="p-3 text-start">المشكلة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(gaps.data?.gaps ?? []).map((g) => (
                  <TableRow key={g.query} className="border-t">
                    <TableCell className="p-3">{g.query}</TableCell>
                    <TableCell className="p-3">{n(g.impressions)}</TableCell>
                    <TableCell className="p-3">{n(g.clicks)}</TableCell>
                    <TableCell className="p-3">{percentText(g.ctrPct)}</TableCell>
                    <TableCell className="p-3">{dec(g.position)}</TableCell>
                    <TableCell className="p-3" dir="ltr">{g.bestPage} ({dec(g.bestPagePosition)})</TableCell>
                    <TableCell className="p-3">{g.reasons.map((r) => GAP_REASON_AR[r]).join(" + ")}</TableCell>
                  </TableRow>
                ))}
                {!gaps.data?.gaps.length && (
                  <TableRow><TableCell colSpan={7} className="p-3 text-muted-foreground">{hasData ? "مفيش كلمات بالشروط دي." : "مفيش بيانات لسه."}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
            {gaps.data?.truncated && <p className="p-3 text-xs text-muted-foreground">القائمة مبنية على أعلى الكلمات ظهورًا بس.</p>}
          </Section>

          <p className="text-xs text-muted-foreground"><Globe2 className="me-1 inline size-3" aria-hidden="true" />أرقام جوجل بتتأخر يوم أو اتنين، وجوجل بيخفي الكلمات النادرة جدًا.</p>
        </div>
      )}
    </div>
  );
}

function BreakdownTable({ title, rows, label, ltr }: { title: string; rows: Ga4Breakdown[]; label: (k: string) => string; ltr?: boolean }) {
  return (
    <div className="min-w-0 rounded border">
      <p className="m-0 border-b bg-muted/40 p-2 text-xs font-semibold text-muted-foreground">{title}</p>
      <Table className="w-full text-sm">
        <TableHeader className="text-xs text-muted-foreground">
          <TableRow>
            <TableHead className="p-2 text-start">المصدر</TableHead>
            <TableHead className="p-2 text-start">زيارات</TableHead>
            <TableHead className="p-2 text-start">زوار</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.key} className="border-t">
              <TableCell className="max-w-64 truncate p-2" dir={ltr ? "ltr" : undefined}>{label(r.key)}</TableCell>
              <TableCell className="p-2">{n(r.sessions)}</TableCell>
              <TableCell className="p-2">{n(r.users)}</TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <TableRow><TableCell colSpan={3} className="p-2 text-muted-foreground">مفيش بيانات.</TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/** Google Analytics 4: how many came, from where, to which pages (live, cached 30 minutes on the server). */
function AnalyticsSection({ days }: { days: number }) {
  const ga = useAsync(() => seoAdmin.analytics(days), [days]);
  const d = ga.data;
  return (
    <Section title="الزيارات (Google Analytics)" description={`آخر ${n(days)} يوم لحد امبارح.`}>
      {ga.error ? (
        <ErrorState error={ga.error} onRetry={ga.reload} />
      ) : !d ? (
        <LoadingState variant="detail" />
      ) : !d.enabled ? (
        <p role="status" className="rounded border border-warning/40 bg-warning/10 p-3 text-sm">
          Google Analytics لسه مش متربط. ضيف <span dir="ltr">GA4_PROPERTY_ID</span> (Variable، رقم الـ property بس) في GitHub مع طريقة الدخول لجوجل، وبعدها اعمل نشر.
        </p>
      ) : !d.ok ? (
        <p role="alert" className="rounded border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{d.message}</p>
      ) : (
        <div className="space-y-4">
          <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["زيارات", n(d.totals.sessions)],
              ["زوار", n(d.totals.users)],
              ["زوار جداد", n(d.totals.newUsers)],
              ["مشاهدات صفحات", n(d.totals.pageViews)],
              ["نسبة التفاعل", `${dec(d.totals.engagementRate)}٪`],
            ].map(([k, v]) => (
              <div key={k} className="rounded border p-3">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="m-0 text-lg font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-3 lg:grid-cols-3">
            <BreakdownTable title="جايين منين" rows={d.channels} label={(k) => CHANNEL_AR[k] ?? k} />
            <BreakdownTable title="أول صفحة دخلوا عليها" rows={d.landingPages} label={(k) => k} ltr />
            <BreakdownTable title="الدولة" rows={d.countries} label={(k) => k} />
          </div>
        </div>
      )}
    </Section>
  );
}
