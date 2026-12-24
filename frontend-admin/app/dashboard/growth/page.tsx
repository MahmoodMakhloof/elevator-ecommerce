"use client";

/**
 * GROWTH — dashboard. Headline: the share of requests that got N offers within M minutes
 * (both set in settings: growth.targetOffers / growth.targetMinutes). Filters: period, country,
 * governorate, category. Campaign spend is typed here and turned into cost per request.
 * API: GET /admin/growth/kpis, /export (xlsx), GET/POST/DELETE /admin/growth/spend.
 */

import { useEffect, useState } from "react";
import { BadgeDollarSign, Clock, Download, Link2, MessageSquareReply, Repeat, TrendingUp, Users, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, ErrorState, LoadingState, PageHeader, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries, useFlatCategories } from "@/components/market/pickers";
import { apiClient } from "@/lib/api/client";
import { monetizationApi } from "@/lib/monetization";
import { growthAdmin, SOURCE_CHANNELS, SOURCE_CHANNEL_AR, type ConciergeKpis } from "@/lib/growth-admin";
import { durationText, flag, isoDay, percentText } from "@/lib/market";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");
const ALL = "__all__";

/** A dropdown whose first option means "no filter" (Radix items cannot have an empty value). */
function Pick({ id, value, onChange, options, allLabel, disabled }: { id: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; allLabel?: string; disabled?: boolean }) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {allLabel !== undefined && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {options.map((o) => (<SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>))}
      </SelectContent>
    </Select>
  );
}

export default function GrowthDashboardPage() {
  const countries = useCountries();
  const categories = useFlatCategories();
  const [from, setFrom] = useState(isoDay(29));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const [regionId, setRegionId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [channel, setChannel] = useState("");
  const [regions, setRegions] = useState<Array<{ id: string; nameAr: string }>>([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setRegionId("");
    setRegions([]);
    if (!countryCode) return;
    let alive = true;
    apiClient
      .getCountryRegions(countryCode)
      .then((r: any) => alive && setRegions(Array.isArray(r) ? r : []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [countryCode]);

  const query = { from, to, countryCode: countryCode || undefined, regionId: regionId || undefined, categoryId: categoryId || undefined, channel: channel || undefined };
  const { data, error, loading, reload } = useAsync(() => growthAdmin.kpis(query), [from, to, countryCode, regionId, categoryId, channel]);

  async function download() {
    setExporting(true);
    try {
      await growthAdmin.exportXlsx(query);
    } catch {
      toast.error("مقدرناش نحمّل الملف");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="مؤشرات النمو"
        description="هل أي فني بيطلب قطعة بيجيله عرضين على الأقل في أقل من ساعتين؟ وجاي منين الطلبات وبكام."
        actions={
          <Button variant="outline" size="sm" onClick={download} disabled={exporting || !data}>
            <Download aria-hidden="true" />
            تحميل Excel
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="g-from">من</Label>
          <Input id="g-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="g-to">إلى</Label>
          <Input id="g-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
        <div className="w-48 space-y-1">
          <Label htmlFor="g-country">الدولة</Label>
          <CountrySelect id="g-country" value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" />
        </div>
        <div className="w-48 space-y-1">
          <Label htmlFor="g-region">المحافظة</Label>
          <Pick id="g-region" value={regionId} onChange={setRegionId} disabled={!regions.length} allLabel={countryCode ? "كل المحافظات" : "اختار دولة الأول"} options={regions.map((r) => ({ value: r.id, label: r.nameAr }))} />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="g-cat">القسم</Label>
          <Pick id="g-cat" value={categoryId} onChange={setCategoryId} allLabel="كل الأقسام" options={categories.map((c) => ({ value: c.id, label: c.nameAr || c.name }))} />
        </div>
        <div className="w-44 space-y-1">
          <Label htmlFor="g-channel">المصدر</Label>
          <Pick id="g-channel" value={channel} onChange={setChannel} allLabel="كل المصادر" options={SOURCE_CHANNELS.map((c) => ({ value: c, label: SOURCE_CHANNEL_AR[c] }))} />
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingState variant="detail" />
      ) : (
        <div className="space-y-5" aria-busy={loading}>
          {data.truncated && (
            <p role="status" className="rounded border border-warning/40 bg-warning/10 p-3 text-sm">
              الفترة فيها طلبات أكتر من {n(data.rowCap)}، فالأرقام محسوبة على أول {n(data.rowCap)} بس. قلّل الفترة أو ضيّق الفلتر.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label={`طلبات جاها ${n(data.requests.target.offers)} عروض في ${n(data.requests.target.minutes)} دقيقة`}
              value={percentText(data.requests.reachedTargetPct)}
              hint={`${n(data.requests.reachedTarget)} من ${n(data.requests.settled)} طلب محسوم · ${n(data.requests.pending)} لسه في المهلة`}
              icon={<MessageSquareReply />}
              tone="success"
            />
            <StatCard label="الطلبات" value={n(data.requests.total)} hint={`${data.window.days} يوم`} icon={<TrendingUp />} />
            <StatCard
              label="وسيط زمن أول عرض"
              value={durationText(data.requests.firstOfferMinutes.median)}
              hint={`P90: ${durationText(data.requests.firstOfferMinutes.p90)}`}
              icon={<Clock />}
            />
            <StatCard label="طلبات بلا أي عرض" value={percentText(data.requests.noOfferPct)} hint={`${n(data.requests.noOffer)} طلب`} icon={<XCircle />} tone={data.requests.noOffer ? "warning" : undefined} />
            {data.returning.windows.map((w) => (
              <StatCard key={w.days} label={`رجعوا بطلب تاني خلال ${n(w.days)} يوم`} value={percentText(w.returnedPct)} hint={`${n(w.returned)} من ${n(w.eligible)} عميل`} icon={<Repeat />} />
            ))}
          </div>

          <ConciergeSection c={data.concierge} />

          <DealSignalsSection />

          <Section title="الأسبوع بأسبوع" description="الأسبوع بيبدأ يوم الاثنين (توقيت UTC). طلبات الأسبوع الأخير ممكن تكون لسه في المهلة.">
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">بداية الأسبوع</TableHead>
                  <TableHead className="p-3 text-start">طلبات جديدة</TableHead>
                  <TableHead className="p-3 text-start">محسومة</TableHead>
                  <TableHead className="p-3 text-start">وصلت الهدف</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.requests.weekly.map((w) => (
                  <TableRow key={w.week} className="border-t">
                    <TableCell className="p-3" dir="ltr">{w.week}</TableCell>
                    <TableCell className="p-3">{n(w.requests)}</TableCell>
                    <TableCell className="p-3">{n(w.settled)}</TableCell>
                    <TableCell className="p-3">{percentText(w.reachedTargetPct)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>

          <Section title="المصادر" description="الطلبات والتسجيلات الجديدة حسب مصدرها. التسجيلات بتتفلتر بالدولة بس." flush>
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">المصدر</TableHead>
                  <TableHead className="p-3 text-start">طلبات</TableHead>
                  <TableHead className="p-3 text-start">تسجيلات جديدة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.sources.totals.map((s) => (
                  <TableRow key={s.channel} className="border-t">
                    <TableCell className="p-3">{SOURCE_CHANNEL_AR[s.channel] ?? s.channel}</TableCell>
                    <TableCell className="p-3">{n(s.requests)}</TableCell>
                    <TableCell className="p-3">{n(s.signups)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>

          <Section title="تكلفة الطلب الواحد" description={data.sources.costAvailable ? "من الإنفاق اللي بتسجّله تحت، موزّع على أيام الفترة." : "مقفولة مع فلتر المحافظة أو القسم لأن الإنفاق مش مقسّم عليهم."} flush>
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">الدولة</TableHead>
                  <TableHead className="p-3 text-start">المصدر</TableHead>
                  <TableHead className="p-3 text-start">الحملة</TableHead>
                  <TableHead className="p-3 text-start">الإنفاق</TableHead>
                  <TableHead className="p-3 text-start">الطلبات</TableHead>
                  <TableHead className="p-3 text-start">تكلفة الطلب</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.sources.cost.map((c) => (
                  <TableRow key={[c.countryCode, c.channel, c.campaign, c.currency].join("|")} className="border-t">
                    <TableCell className="p-3">{flag(c.countryCode)} {c.countryCode}</TableCell>
                    <TableCell className="p-3">{SOURCE_CHANNEL_AR[c.channel] ?? c.channel}</TableCell>
                    <TableCell className="p-3">{c.campaign || "كل القناة"}</TableCell>
                    <TableCell className="p-3">{n(Math.round(c.spend * 100) / 100)} {c.currency}</TableCell>
                    <TableCell className="p-3">{n(c.requests)}</TableCell>
                    <TableCell className="p-3">{c.costPerRequest === null ? "—" : `${n(Math.round(c.costPerRequest * 100) / 100)} ${c.currency}`}</TableCell>
                  </TableRow>
                ))}
                {!data.sources.cost.length && (
                  <TableRow><TableCell colSpan={6} className="p-3 text-muted-foreground">مفيش إنفاق مسجّل في الفترة دي.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Section>

          <SpendSection countries={countries} onChanged={reload} />

          <Section title="التجار" description={`${n(data.traders.active)} تاجر ردّ على طلب في الفترة · نسبة الرد على اللي اتبعتلهم ${percentText(data.traders.responseRatePct)}. الأبطأ ردًا (ردّ على ${n(data.traders.minAnswered)} طلبات أو أكتر):`} flush>
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">التاجر</TableHead>
                  <TableHead className="p-3 text-start">وصله</TableHead>
                  <TableHead className="p-3 text-start">ردّ</TableHead>
                  <TableHead className="p-3 text-start">نسبة الرد</TableHead>
                  <TableHead className="p-3 text-start">متوسط الرد</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.traders.slowest.map((t) => (
                  <TableRow key={t.trader.id} className="border-t">
                    <TableCell className="p-3">{t.trader.companyName ?? t.trader.id}</TableCell>
                    <TableCell className="p-3">{n(t.received)}</TableCell>
                    <TableCell className="p-3">{n(t.answered)}</TableCell>
                    <TableCell className="p-3">{percentText(t.responseRatePct)}</TableCell>
                    <TableCell className="p-3">{durationText(t.avgReplyMinutes)}</TableCell>
                  </TableRow>
                ))}
                {!data.traders.slowest.length && (
                  <TableRow><TableCell colSpan={5} className="p-3 text-muted-foreground">مفيش تجار كفاية للمقارنة في الفترة دي.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Section>

          <p className="text-xs text-muted-foreground"><Users className="me-1 inline size-3" aria-hidden="true" />اتحسب <DateText value={data.generatedAt} /></p>
        </div>
      )}
    </div>
  );
}

function SpendSection({ countries, onChanged }: { countries: ReturnType<typeof useCountries>; onChanged: () => void }) {
  const list = useAsync(() => growthAdmin.spend(), []);
  const [channel, setChannel] = useState("ADS");
  const [campaign, setCampaign] = useState("");
  const [country, setCountry] = useState("");
  const [amount, setAmount] = useState("");
  const [start, setStart] = useState(isoDay(6));
  const [end, setEnd] = useState(isoDay(0));
  const [busy, setBusy] = useState(false);

  async function add() {
    const value = Number(amount);
    if (!country || !Number.isFinite(value) || value <= 0) {
      toast.error("اختار الدولة واكتب المبلغ");
      return;
    }
    setBusy(true);
    try {
      await growthAdmin.addSpend({ channel, campaign: campaign.trim() || undefined, countryCode: country, amount: value, periodStart: start, periodEnd: end });
      toast.success("اتسجّل الإنفاق");
      setAmount("");
      setCampaign("");
      list.reload();
      onChanged();
    } catch (e: any) {
      const m = e?.response?.data?.message;
      toast.error(typeof m === "string" ? m : "مقدرناش نسجّل الإنفاق");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await growthAdmin.removeSpend(id);
      list.reload();
      onChanged();
    } catch {
      toast.error("مقدرناش نمسح السطر");
    }
  }

  return (
    <Section title="إنفاق الحملات" description="اكتب اللي صرفته على كل قناة. العملة بتتاخد من الدولة، وكل مبلغ بيتوزّع على أيام فترته.">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40 space-y-1">
          <Label htmlFor="s-channel">القناة</Label>
          <Pick id="s-channel" value={channel} onChange={setChannel} options={SOURCE_CHANNELS.map((c) => ({ value: c, label: SOURCE_CHANNEL_AR[c] }))} />
        </div>
        <div className="w-44 space-y-1">
          <Label htmlFor="s-campaign">الحملة (اختياري)</Label>
          <Input id="s-campaign" value={campaign} maxLength={120} onChange={(e) => setCampaign(e.target.value)} dir="ltr" />
        </div>
        <div className="w-44 space-y-1">
          <Label htmlFor="s-country">الدولة</Label>
          <CountrySelect id="s-country" value={country} onChange={setCountry} countries={countries} emptyLabel="اختار" />
        </div>
        <div className="w-32 space-y-1">
          <Label htmlFor="s-amount">المبلغ</Label>
          <Input id="s-amount" type="number" min="0" step="0.01" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="s-start">من</Label>
          <Input id="s-start" type="date" dir="ltr" value={start} max={end} onChange={(e) => e.target.value && setStart(e.target.value)} className="w-40" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="s-end">إلى</Label>
          <Input id="s-end" type="date" dir="ltr" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} className="w-40" />
        </div>
        <Button onClick={add} disabled={busy}>سجّل</Button>
      </div>
      {list.data && list.data.length > 0 && (
        <Table className="mt-4 w-full text-sm">
          <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
            <TableRow>
              <TableHead className="p-3 text-start">القناة</TableHead>
              <TableHead className="p-3 text-start">الحملة</TableHead>
              <TableHead className="p-3 text-start">الدولة</TableHead>
              <TableHead className="p-3 text-start">المبلغ</TableHead>
              <TableHead className="p-3 text-start">الفترة</TableHead>
              <TableHead className="p-3" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data.map((s) => (
              <TableRow key={s.id} className="border-t">
                <TableCell className="p-3">{SOURCE_CHANNEL_AR[s.channel] ?? s.channel}</TableCell>
                <TableCell className="p-3">{s.campaign || "كل القناة"}</TableCell>
                <TableCell className="p-3">{flag(s.countryCode)} {s.countryCode}</TableCell>
                <TableCell className="p-3">{n(s.amount)} {s.currency}</TableCell>
                <TableCell className="p-3" dir="ltr">{s.periodStart} → {s.periodEnd}</TableCell>
                <TableCell className="p-3"><Button variant="ghost" size="sm" onClick={() => remove(s.id)}>مسح</Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

const money = (m: Array<{ currency: string; amount: number }>) => (m.length ? m.map((x) => `${n(x.amount)} ${x.currency}`).join(" + ") : "—");

function FunnelTable({ rows, label, withContacts }: { rows: ConciergeKpis["funnel"]["byChannel"]; label: (r: ConciergeKpis["funnel"]["byChannel"][number]) => string; withContacts: boolean }) {
  return (
    <Table className="w-full text-sm">
      <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
        <TableRow>
          <TableHead className="p-3 text-start" />
          {withContacts && <TableHead className="p-3 text-start">تواصل واتساب</TableHead>}
          <TableHead className="p-3 text-start">طلبات</TableHead>
          <TableHead className="p-3 text-start">جاله عرض</TableHead>
          <TableHead className="p-3 text-start">أول عرض سريع</TableHead>
          <TableHead className="p-3 text-start">صفقات مؤكدة</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key || "none"} className="border-t">
            <TableCell className="p-3">{label(r)}</TableCell>
            {withContacts && <TableCell className="p-3">{r.contacts === null ? "—" : n(r.contacts)}</TableCell>}
            <TableCell className="p-3">{n(r.requests)}</TableCell>
            <TableCell className="p-3">{n(r.withOffer)} ({percentText(r.withOfferPct)})</TableCell>
            <TableCell className="p-3">{n(r.fastFirst)} ({percentText(r.fastFirstPct)})</TableCell>
            <TableCell className="p-3">{n(r.bought)} ({percentText(r.boughtPct)})</TableCell>
          </TableRow>
        ))}
        {!rows.length && (
          <TableRow><TableCell colSpan={withContacts ? 6 : 5} className="p-3 text-muted-foreground">مفيش طلبات في الفترة دي.</TableCell></TableRow>
        )}
      </TableBody>
    </Table>
  );
}

/** Concierge KPIs: funnel contact → request → first valid offer → deal, deal value and margin, trader replies by link vs app. */
function ConciergeSection({ c }: { c: ConciergeKpis }) {
  const f = c.funnel;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={`أول عرض صالح خلال ${n(f.firstOfferMinutes)} دقيقة`} value={percentText(f.total.fastFirstPct)} hint={`${n(f.total.fastFirst)} من ${n(f.total.fastFirstSettled)} طلب محسوم`} icon={<Clock />} tone="success" />
        <StatCard label="صفقات مؤكدة" value={n(f.deals.count)} hint={`قيمتها ${money(f.deals.value)} · المتوسط ${money(f.deals.average)}`} icon={<BadgeDollarSign />} />
        <StatCard label="هامش مونترا من الشغل اليدوي" value={money(f.deals.margin)} hint={`${n(f.deals.conciergeCount)} صفقة عبر مونترا · ${money(f.deals.conciergeValue)}`} icon={<BadgeDollarSign />} />
        <StatCard
          label="ردود التجار بالرابط"
          value={percentText(c.replies.linkSharePct)}
          hint={`رابط ${n(c.replies.link.replies)} (متوسط ${durationText(c.replies.link.avgReplyMinutes)}) · تطبيق ${n(c.replies.app.replies)} (متوسط ${durationText(c.replies.app.avgReplyMinutes)})`}
          icon={<Link2 />}
        />
      </div>
      <Section title="من التواصل للصفقة — حسب المصدر" description={f.contactsAvailable ? "تواصل واتساب = محادثات جديدة (غير التجار) في الفترة. باقي المصادر بتبدأ من الطلب." : "عدد التواصل مقفول مع فلتر الدولة أو المحافظة أو القسم لأن محادثات واتساب مالهاش دولة."} flush>
        <FunnelTable rows={f.byChannel} withContacts={f.contactsAvailable} label={(r) => SOURCE_CHANNEL_AR[r.key] ?? r.key} />
      </Section>
      <Section title="من الطلب للصفقة — حسب المحافظة" flush>
        <FunnelTable rows={f.byRegion} withContacts={false} label={(r) => r.nameAr ?? (r.key ? r.key : "غير محددة")} />
      </Section>
    </>
  );
}


/**
 * جودة تأكيد الصفقات (audit B-4). «اشتريت؟» اختياري وقليل الردود، فالرقم الحقيقي بين
 * حد أدنى (اللي العملاء قالوه) وحد أعلى (لو كل اللي قاله التاجر وحده حقيقي). الاتنين
 * بيتعرضوا منفصلين ومش بيتجمعوا في رقم واحد، وصفقات «مونترا كوسيط» لها بند لوحدها.
 */
function DealSignalsSection() {
  const { data, error, loading } = useAsync(() => monetizationApi.dealSignals(30), []);
  if (error && !data) return null;
  return (
    <Section
      title="جودة تأكيد الصفقات"
      description="آخر 30 يومًا. «العميل قال» هو الحد الأدنى للصفقات الحقيقية. «التاجر قال بس» إشارة تانية مش تأكيد، وما بتتحسبش ضمن الصفقات المؤكدة."
    >
      {loading && !data ? (
        <LoadingState variant="cards" />
      ) : data ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="العميل قال إنه اشترى" value={n(data.selfReported)} hint={`منها ${n(data.selfReportedWithAmount)} بمبلغ تقريبي`} tone="success" />
            <StatCard label="والتاجر أكّد كمان" value={n(data.corroborated)} hint={data.corroboratedPct === null ? "لا توجد بيانات" : `${percentText(data.corroboratedPct)} من اللي العملاء قالوه`} />
            <StatCard label="التاجر قال «تمت» والعميل ما ردّش" value={n(data.inferredTraderOnly)} hint="مستنتجة: مش مؤكدة" tone={data.inferredTraderOnly ? "warning" : undefined} />
            <StatCard label="العميل قال اشترى والتاجر قال «ما تمتش»" value={n(data.disputed)} hint="محتاجة مراجعة" tone={data.disputed ? "danger" : undefined} />
          </div>
          <p className="text-sm text-muted-foreground">
            الحد الأدنى {n(data.lowerBound)} · الحد الأعلى {n(data.upperBound)} صفقة. من {n(data.reveals)} تواصل، نسبة رد العملاء {percentText(data.answerRatePct)}، و{n(data.revealsNoSignal)} تواصل بلا أي إشارة.
            {data.montraFulfilled > 0 && ` وفيه ${n(data.montraFulfilled)} صفقة «مونترا كوسيط» محسوبة لوحدها.`}
          </p>
        </div>
      ) : null}
    </Section>
  );
}
