"use client";

/**
 * OWNER: agent "PROVIDERS". Services monetization phase and numbers (no code
 * change needed to switch): OPEN → SUBSCRIPTION (N free answers per month,
 * monthly price per country) → BOOKING (commission; payment flow not built
 * yet). Plus the services KPIs for a date range and country.
 */

import { useEffect, useState } from "react";
import { BarChart3, Clock, MessageSquareReply, Star, Users, Wrench } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState, PageHeader, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { PHASE_AR, providersAdmin, type Phase, type ProviderSettings } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

export default function ProvidersSettingsPage() {
  const countries = useCountries();
  const settings = useAsync(() => providersAdmin.settings(), []);
  const [form, setForm] = useState<ProviderSettings | null>(null);
  const [priceCountry, setPriceCountry] = useState("EG");
  const [saving, setSaving] = useState(false);
  const [range, setRange] = useState({ from: "", to: "", countryCode: "" });
  const kpis = useAsync(() => providersAdmin.kpis({ from: range.from || undefined, to: range.to || undefined, countryCode: range.countryCode || undefined }) as Promise<any>, [range]);

  useEffect(() => {
    if (settings.data && !form) setForm(settings.data);
  }, [settings.data, form]);

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      setForm(await providersAdmin.saveSettings(form));
      toast.success("تم حفظ الإعدادات");
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setSaving(false);
    }
  };

  const k = kpis.data;
  return (
    <div className="space-y-5">
      <PageHeader title="مؤشرات وإعدادات خدمات الفنيين" description="بدّل مرحلة تحقيق الدخل دون تعديل برمجي، وتابع أداء الطلبات ومقدّمي الخدمة." />
      <ServicesNav />
      <Section title="مرحلة تحقيق الدخل والأسعار">
        {settings.error ? (
          <ErrorState error={settings.error} onRetry={settings.reload} />
        ) : !form ? (
          <LoadingState variant="detail" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="phase">المرحلة</Label>
              <select id="phase" value={form.phase} onChange={(e) => setForm({ ...form, phase: e.target.value as Phase })} className="h-10 w-full rounded border border-input bg-card px-3 text-sm">
                {(Object.keys(PHASE_AR) as Phase[]).map((p) => <option key={p} value={p}>{PHASE_AR[p]}</option>)}
              </select>
              {form.phase === "BOOKING" && <p className="text-xs text-warning">الحجز والدفع عبر مونترا لم يُبنَ بعد: يظهر للعميل زر «قريبًا» فقط، وتعمل قواعد الاشتراك كما في المرحلة 2.</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="free">ردود مجانية شهريًا بدون اشتراك</Label>
              <Input id="free" dir="ltr" inputMode="numeric" value={String(form.freeJobsPerMonth)} onChange={(e) => setForm({ ...form, freeJobsPerMonth: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ttl">مدة استقبال العروض على الطلب (أيام)</Label>
              <Input id="ttl" dir="ltr" inputMode="numeric" value={String(form.jobTtlDays)} onChange={(e) => setForm({ ...form, jobTtlDays: Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1) })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="commission">عمولة مونترا على رسوم المعاينة المحجوزة (%)</Label>
              <Input id="commission" dir="ltr" inputMode="decimal" value={String(form.bookingCommissionPercent)} onChange={(e) => setForm({ ...form, bookingCommissionPercent: Math.min(100, Number(e.target.value) || 0) })} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>سعر الاشتراك الشهري لكل دولة (بعملتها)</Label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48"><CountrySelect value={priceCountry} onChange={setPriceCountry} countries={countries} /></div>
                <Input
                  className="w-40"
                  dir="ltr"
                  inputMode="decimal"
                  value={form.subscriptionPrices[priceCountry] != null ? String(form.subscriptionPrices[priceCountry]) : ""}
                  placeholder="غير متاح"
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    const next = { ...form.subscriptionPrices };
                    if (e.target.value.trim() && Number.isFinite(n) && n > 0) next[priceCountry] = n;
                    else delete next[priceCountry];
                    setForm({ ...form, subscriptionPrices: next });
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {Object.keys(form.subscriptionPrices).length
                  ? Object.entries(form.subscriptionPrices).map(([c, v]) => `${c}: ${v}`).join(" · ")
                  : "لا توجد أسعار: الاشتراك غير متاح في أي دولة."}{" "}
                الدفع من المحفظة متاح بعملة المحفظة (EGP) فقط؛ غيرها بالتحويل البنكي.
              </p>
            </div>
            <div className="sm:col-span-2">
              <Button onClick={save} disabled={saving}>حفظ</Button>
            </div>
          </div>
        )}
      </Section>

      <Section title="المؤشرات">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1"><Label htmlFor="from">من</Label><Input id="from" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="to">إلى</Label><Input id="to" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>
          <div className="w-48"><CountrySelect value={range.countryCode} onChange={(v) => setRange({ ...range, countryCode: v })} countries={countries} emptyLabel="كل الدول" /></div>
        </div>
        {kpis.error ? (
          <ErrorState error={kpis.error} onRetry={kpis.reload} />
        ) : !k ? (
          <LoadingState variant="cards" />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard label="طلبات الفنيين" value={k.jobs.total} icon={<Wrench className="size-5" />} />
              <StatCard label="طلبات وصلها عرض" value={k.jobs.withOfferPercent == null ? "—" : `${k.jobs.withOfferPercent}%`} icon={<MessageSquareReply className="size-5" />} />
              <StatCard label="الوقت الوسيط لأول عرض" value={k.jobs.medianMinutesToFirstOffer == null ? "—" : `${k.jobs.medianMinutesToFirstOffer} دقيقة`} icon={<Clock className="size-5" />} />
              <StatCard label="نسبة التواصل" value={k.jobs.revealPercent == null ? "—" : `${k.jobs.revealPercent}%`} icon={<BarChart3 className="size-5" />} />
              <StatCard label="مقدّمو الخدمة في الدليل" value={k.providers.listed} hint={`موقوف ${k.providers.muted} · مخفي ${k.providers.hidden} · مشتركون ${k.providers.subscribers}`} icon={<Users className="size-5" />} />
              <StatCard label="معدل رد مقدّمي الخدمة" value={k.providers.responseRate == null ? "—" : `${k.providers.responseRate}%`} icon={<MessageSquareReply className="size-5" />} />
              <StatCard label="التقييمات" value={k.ratings.count} hint={k.ratings.average ? `المتوسط ${k.ratings.average}` : undefined} icon={<Star className="size-5" />} />
              <StatCard label="إيصالات اشتراك تنتظر المراجعة" value={k.subscriptions.pendingReceipts} />
              <StatCard label="بلاغات مفتوحة" value={k.openReports} />
            </div>
            {k.subscriptions.revenue.length > 0 && (
              <p className="text-sm">إيرادات الاشتراكات في الفترة: {k.subscriptions.revenue.map((r: any) => `${money(r.amount, r.currency)} (${r.count})`).join(" · ")}</p>
            )}
            {k.jobs.perCategory.length > 0 && (
              <p className="text-sm text-muted-foreground">حسب الخدمة: {k.jobs.perCategory.map((s: any) => `${s.category} ${s.count}`).join(" · ")}</p>
            )}
            {k.jobs.perDay.length > 0 && (
              <p className="text-xs text-muted-foreground">يوميًا: {k.jobs.perDay.map((d: any) => `${d.date}: ${d.count}`).join(" · ")}</p>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
