"use client";

/**
 * OWNER: agent "PROVIDERS". Services monetization phase and numbers (no code
 * change needed to switch): OPEN → SUBSCRIPTION (N free answers per month,
 * monthly price per country). The old BOOKING phase and its booking
 * commission were removed (year-1 model: Montra takes no fee on visits).
 * Plus the services KPIs for a date range and country.
 */

import { useEffect, useState } from "react";
import { BarChart3, Clock, MessageSquareReply, Star, Users, Wrench } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, LoadingState, PageHeader, Section, StatCard, usePrompt } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { isStaleSettingsError, settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { money } from "@/lib/market";
import { confirmationRequired } from "@/lib/monetization";
import { PHASE_AR, providersAdmin, type InstantSettings, type Phase, type ProviderSettings } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

export default function ProvidersSettingsPage() {
  const countries = useCountries();
  const settings = useAsync(() => providersAdmin.settings(), []);
  const [form, setForm] = useState<ProviderSettings | null>(null);
  const [priceCountry, setPriceCountry] = useState("EG");
  const [saving, setSaving] = useState(false);
  const { prompt, dialog } = usePrompt();
  const [range, setRange] = useState({ from: "", to: "", countryCode: "" });
  const kpis = useAsync(() => providersAdmin.kpis({ from: range.from || undefined, to: range.to || undefined, countryCode: range.countryCode || undefined }) as Promise<any>, [range]);

  useEffect(() => {
    if (settings.data && !form) setForm(settings.data);
  }, [settings.data, form]);

  const save = async (confirmOpen?: string[]): Promise<void> => {
    if (!form) return;
    setSaving(true);
    try {
      const { version, ...values } = form;
      // The response carries the new version, so a second save does not 409.
      setForm(await providersAdmin.saveSettings({ ...values, expectedVersion: version ?? undefined, confirmOpen }));
      toast.success("تم حفظ الإعدادات");
    } catch (e) {
      // A profit switch (job commission) opened early or with unmet gates: type its phrase to confirm.
      const need = confirmationRequired(e);
      if (need) {
        const phrases: string[] = [];
        for (const m of need) {
          const typed = await prompt({
            title: "فتح مفتاح ربح قبل جاهزيته؟",
            description: `${m.unmetAr.join("؛ ")}. هذا قرار استرشادي وليس منعًا، لكنه يُسجَّل باسمك في سجل النشاط.`,
            label: `للتأكيد اكتب: ${m.phrase}`,
            dir: "ltr",
            confirmLabel: "افتح المفتاح",
            validate: (v) => (v.trim() === m.phrase ? null : `اكتب النص بالضبط: ${m.phrase}`),
          });
          if (typed === null) {
            setSaving(false);
            return;
          }
          phrases.push(m.phrase);
        }
        setSaving(false);
        return save(phrases);
      }
      toast.error(settingsSaveErrorMessage(e, apiErrorText(e)));
      // Someone else saved first: reload so the next edit starts from their values.
      if (isStaleSettingsError(e)) {
        try {
          setForm(await providersAdmin.settings());
        } catch {
          /* the toast already told the admin to reload */
        }
      }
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
              <Select value={form.phase} onValueChange={(v) => setForm({ ...form, phase: v as Phase })}>
                <SelectTrigger id="phase" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(PHASE_AR) as Phase[]).map((p) => <SelectItem key={p} value={p}>{PHASE_AR[p]}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {form.phase === "OPEN"
                  ? "مفتوح: كل فني وشركة يرد على الطلبات مجانًا وبلا حد. مناسب لبناء السوق وجمع البيانات."
                  : "اشتراكات: غير المشترك يرد على عدد محدود من الطلبات الجديدة كل شهر (الحقل أدناه)، والمشترك بلا حد ويظهر أولًا في الدليل. يدفع مقدّم الخدمة من المحفظة أو بتحويل بنكي."}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="free">ردود مجانية شهريًا بدون اشتراك</Label>
              <Input id="free" dir="ltr" inputMode="numeric" value={String(form.freeJobsPerMonth)} onChange={(e) => setForm({ ...form, freeJobsPerMonth: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
              <p className="text-xs text-muted-foreground">يُطبَّق في مرحلة الاشتراكات فقط. 0 = الرد على الطلبات للمشتركين وحدهم. تعديل عرض سابق لا يُحتسب.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ttl">مدة استقبال العروض على الطلب (أيام)</Label>
              <Input id="ttl" dir="ltr" inputMode="numeric" value={String(form.jobTtlDays)} onChange={(e) => setForm({ ...form, jobTtlDays: Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1) })} />
              <p className="text-xs text-muted-foreground">بعدها يُغلق طلب «اطلب فني» تلقائيًا ويُبلَّغ العميل إن لم تصله عروض.</p>
            </div>
            <div className="space-y-2 rounded-md border p-3 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={!!form.contractBilling} onChange={(e) => setForm({ ...form, contractBilling: e.target.checked })} />
                تحصيل عقود الصيانة عبر مونترا (مفتاح ربح — مُطفأ افتراضيًا)
              </label>
              <p className="text-xs text-muted-foreground">
                مُطفأ: يتفق الفني أو الشركة مع العميل ويُدفع المبلغ مباشرةً بينهما، وتسجّل مونترا السعر الشهري المتفق عليه فقط لأغراض البيانات.
                مُشغَّل: تُوسَم العقود الجديدة بـ«تحصيل داخل التطبيق» تمهيدًا لتحصيل الاشتراك الشهري من العميل وخصم العمولة أدناه. تدفق الدفع نفسه لم يُبنَ بعد، فلا تُشغّله قبل إطلاقه.
              </p>
              <div className="flex items-center gap-2">
                <Label htmlFor="ccommission" className="shrink-0">عمولة مونترا على العقود (%)</Label>
                <Input id="ccommission" className="w-28" dir="ltr" inputMode="decimal" value={String(form.contractCommissionPercent ?? 0)} onChange={(e) => setForm({ ...form, contractCommissionPercent: Math.min(100, Number(e.target.value) || 0) })} />
              </div>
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
              <Button onClick={() => save()} disabled={saving}>حفظ</Button>
            </div>
          </div>
        )}
      </Section>

      <Section title="الطلبات الفورية (فني فوري)">
        {!form ? (
          <LoadingState variant="detail" />
        ) : (
          <InstantDispatchForm
            value={form.instant}
            onChange={(instant) => setForm({ ...form, instant })}
            onSave={() => save()}
            saving={saving}
          />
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
            {k.contracts && (
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label="عقود صيانة سارية" value={Object.values((k.contracts.active ?? []) as any[]).reduce((s: number, r: any) => s + r.contracts, 0)} hint={(k.contracts.active ?? []).map((r: any) => `${r.elevators} مصعد · ${money(r.monthlyValue, r.currency)} شهريًا`).join(" · ") || undefined} />
                <StatCard label="عروض عقود في الفترة" value={k.contracts.proposed} hint={k.contracts.acceptRate == null ? undefined : `نسبة القبول ${k.contracts.acceptRate}%`} />
                <StatCard label="زيارات الصيانة المنفّذة" value={k.contracts.visits.doneRate == null ? "—" : `${k.contracts.visits.doneRate}%`} hint={`فائتة ${k.contracts.visits.missed} · معترض عليها ${k.contracts.visits.disputed}`} />
              </div>
            )}
            {k.deals && (
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label="«مع مَن اتفقت؟» — نسبة الإجابة" value={k.deals.answerRate == null ? "—" : `${k.deals.answerRate}%`} hint={`سُئل ${k.deals.asked} · أجاب ${k.deals.answered}`} />
                <StatCard label="تعاقدوا عبر مونترا" value={k.deals.hiredHereRate == null ? "—" : `${k.deals.hiredHereRate}%`} hint={`هنا ${k.deals.byAnswer.HIRED} · من الخارج ${k.deals.byAnswer.HIRED_ELSEWHERE} · لم يتعاقدوا ${k.deals.byAnswer.NO_DEAL} · لم يتفقوا بعد ${k.deals.byAnswer.NOT_YET}`} />
                <StatCard label="متوسط سعر الصفقة (الوسيط)" value={(k.deals.medianPrice ?? []).map((m: any) => money(m.median, m.currency)).join(" · ") || "—"} />
              </div>
            )}
            {k.trust && (
              <p className="text-sm text-muted-foreground">
                شارات الثقة: {k.trust.withConfirmedDeals} مقدّم خدمة لديه صفقات مؤكدة ({k.trust.confirmedDeals} صفقة) · {k.trust.withActiveContracts} لديه عقود سارية ·
                متوسط تقييمات «صفقة مؤكدة» {k.trust.avgDealRatingShare == null ? "—" : `${k.trust.avgDealRatingShare}%`}
              </p>
            )}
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
      {dialog}
    </div>
  );
}

function NumField({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} dir="ltr" inputMode="numeric" value={String(value)} onChange={(e) => onChange(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Switch 1 of the technicians channel: OFFERS (default) or INSTANT dispatch, and its dials. */
function InstantDispatchForm({ value, onChange, onSave, saving }: { value: InstantSettings; onChange: (v: InstantSettings) => void; onSave: () => void; saving: boolean }) {
  const set = <K extends keyof InstantSettings>(k: K, v: InstantSettings[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="dispatch-mode">طريقة توزيع الطلبات الجديدة</Label>
        <Select value={value.dispatchMode} onValueChange={(v) => set("dispatchMode", v as InstantSettings["dispatchMode"])}>
          <SelectTrigger id="dispatch-mode" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="OFFERS">عروض: كل الفنيين يرسلون عروضهم (الوضع الحالي)</SelectItem>
            <SelectItem value="INSTANT">فوري: أقرب فني يقبل الطلب أولًا بأول</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          التغيير يسري على الطلبات الجديدة فقط؛ الطلبات الجارية تكمل بالطريقة التي بدأت بها. عقود الصيانة تبقى بالعروض دائمًا. الدفع مباشر بين العميل والفني ولا عمولة في هذه المرحلة.
        </p>
      </div>
      <NumField id="i-window" label="مهلة قبول الفني (ثانية)" hint="من 30 إلى 900" value={value.acceptWindowSeconds} onChange={(n) => set("acceptWindowSeconds", n)} />
      <NumField id="i-wave" label="عدد الفنيين في كل موجة" hint="يصلهم الطلب معًا، وأول من يقبل يأخذه" value={value.waveSize} onChange={(n) => set("waveSize", n)} />
      <NumField id="i-waves" label="أقصى عدد موجات" value={value.maxWaves} onChange={(n) => set("maxWaves", n)} />
      <NumField id="i-radius" label="نصف قطر البحث (كم)" hint="0 = حسب المنطقة فقط" value={value.radiusKm} onChange={(n) => set("radiusKm", n)} />
      <NumField id="i-active" label="أقصى طلبات فورية نشطة لكل فني" value={value.maxActivePerProvider} onChange={(n) => set("maxActivePerProvider", n)} />
      <NumField id="i-auto" label="تأكيد الدفع تلقائيًا بعد (ساعة)" hint="لو لم يؤكد العميل بعد تقرير الفني" value={value.autoConfirmPaymentHours} onChange={(n) => set("autoConfirmPaymentHours", n)} />
      <NumField id="i-noshow" label="مهلة «الفني لم يحضر» (دقيقة)" hint="بعدها يستطيع العميل طلب فني آخر" value={value.noShowMinutes} onChange={(n) => set("noShowMinutes", n)} />
      <div className="space-y-2 rounded-md border p-3 sm:col-span-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={value.fallbackToOffers} onChange={(e) => set("fallbackToOffers", e.target.checked)} />
          عند عدم توفر فني: حوّل الطلب إلى عروض
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={value.shareContactsAfterAccept} onChange={(e) => set("shareContactsAfterAccept", e.target.checked)} />
          شارك أرقام التواصل بين العميل والفني بعد القبول
        </label>
        <div className="flex items-center gap-2">
          <Label htmlFor="i-visit" className="shrink-0">رسوم الزيارة</Label>
          <Select value={value.visitFeePolicy} onValueChange={(v) => set("visitFeePolicy", v as InstantSettings["visitFeePolicy"])}>
            <SelectTrigger id="i-visit" className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="CUSTOMER">يحددها الفني في التقرير</SelectItem>
              <SelectItem value="WAIVED_IF_REPAIRED">تُلغى إن تم الإصلاح</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <CommissionFields value={value} set={set} />
      <div className="sm:col-span-2">
        <Button onClick={onSave} disabled={saving}>حفظ</Button>
      </div>
    </div>
  );
}

/** Commission on instant jobs (profit switch, off by default) and the dues limit that pauses a technician. */
function CommissionFields({ value, set }: { value: InstantSettings; set: <K extends keyof InstantSettings>(k: K, v: InstantSettings[K]) => void }) {
  const countries = useCountries();
  const [country, setCountry] = useState("EG");
  const limits = value.providerDuesLimit ?? {};
  return (
    <div className="space-y-3 rounded-md border p-3 sm:col-span-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={value.jobCommissionEnabled} onChange={(e) => set("jobCommissionEnabled", e.target.checked)} />
        عمولة مونترا على الطلبات الفورية (مفتاح ربح — مُطفأ افتراضيًا)
      </label>
      <p className="text-xs text-muted-foreground">
        مُطفأ: لا عمولة. مُشغَّل: تُحسب العمولة على الطلبات الجديدة فقط عند التسوية بعد انتهاء مهلة النزاع، وتصدر فاتورة على الفني يسددها من صفحة «مستحقاتي». لا يرى العميل العمولة أبدًا.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="jc-percent">نسبة العمولة (%)</Label>
          <Input id="jc-percent" dir="ltr" inputMode="decimal" value={String(value.jobCommissionPercent)} onChange={(e) => set("jobCommissionPercent", Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="jc-base">أساس الحساب</Label>
          <Select value={value.jobCommissionBase} onValueChange={(v) => set("jobCommissionBase", v as InstantSettings["jobCommissionBase"])}>
            <SelectTrigger id="jc-base" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="LABOUR_AND_VISIT">المصنعية والزيارة (بدون قطع الغيار)</SelectItem>
              <SelectItem value="TOTAL">الإجمالي</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <NumField id="jc-window" label="مهلة النزاع (ساعة)" hint="بعد الدفع، ثم تتم التسوية" value={value.disputeWindowHours} onChange={(n) => set("disputeWindowHours", n)} />
      </div>
      <div className="space-y-2 rounded-md border p-3">
        <Label htmlFor="jc-pay">طريقة دفع الطلبات الفورية (مفتاح ربح)</Label>
        <Select value={value.jobPayment ?? "DIRECT_CASH"} onValueChange={(v) => set("jobPayment", v as InstantSettings["jobPayment"])}>
          <SelectTrigger id="jc-pay" className="w-full sm:w-72"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="DIRECT_CASH">مباشرة للفني (افتراضي)</SelectItem>
            <SelectItem value="THROUGH_MONTRA">عبر مونترا (محفظة أو تحويل بنكي)</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          «عبر مونترا»: العميل يدفع لمونترا من المحفظة أو بتحويل بنكي مع إيصال تؤكده الإدارة، ثم يُضاف صافي الفني (بعد العمولة) إلى محفظته بعد مهلة النزاع. يُطبَّق على الطلبات الجديدة بالجنيه المصري فقط، وما بدأ قبل التغيير يكمل بطريقته. يتطلب بيانات الحساب البنكي لمونترا.
        </p>
      </div>
      <div className="space-y-2">
        <Label>حد المستحقات المفتوحة لكل دولة (بعملتها)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48"><CountrySelect value={country} onChange={setCountry} countries={countries} /></div>
          <Input
            className="w-40"
            dir="ltr"
            inputMode="decimal"
            value={limits[country] != null ? String(limits[country]) : ""}
            placeholder="بلا حد"
            onChange={(e) => {
              const n = Number(e.target.value);
              const next = { ...limits };
              if (e.target.value.trim() && Number.isFinite(n) && n > 0) next[country] = n;
              else delete next[country];
              set("providerDuesLimit", next);
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {Object.keys(limits).length ? Object.entries(limits).map(([c, v]) => `${c}: ${v}`).join(" · ") : "بلا حد في أي دولة."}{" "}
          الفني الذي تتجاوز مستحقاته المفتوحة الحد لا تصله الطلبات الفورية الجديدة حتى يسدد (العروض لا تتأثر).
        </p>
      </div>
    </div>
  );
}
