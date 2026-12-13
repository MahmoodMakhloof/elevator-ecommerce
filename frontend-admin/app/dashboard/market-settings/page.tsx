"use client";

/**
 * COMPLETE-MARKET — the open-market profit switch (no deploy needed):
 * phase OPEN (free, default) → QUOTA (N free new offers per month, then an
 * upsell) → SUBSCRIPTION (the same quota; subscribers ranked first), the
 * monthly price per country, the no-response rescue delay; trader
 * subscription receipts to approve or reject; traders subscribed or exempt now.
 */

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CreditCard } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, Section, StatusBadge, usePrompt } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { isStaleSettingsError, settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { money } from "@/lib/market";
import { MARKET_PHASE_AR, MARKET_TIMING_FIELDS, WIDEN_FIELDS, FOUNDING_FIELDS, TRADER_LINK_FIELDS, CONCIERGE_FIELDS, CHAT_FIELDS, marketCompleteAdmin, type MarketPhase, type MarketSettings } from "@/lib/market-complete";
import { FeaturedSettings, FeaturedTab } from "@/components/market/featured-admin";
import { useAsync } from "@/lib/use-async";

const SUB_STATUS_AR: Record<string, string> = {
  RECEIPT_SUBMITTED: "إيصالات بانتظار المراجعة",
  PENDING: "بانتظار التحويل",
  ACTIVE: "مفعّلة",
  REJECTED: "مرفوضة",
  CANCELLED: "ملغاة",
};

export default function MarketSettingsPage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return (
    <Suspense fallback={<LoadingState variant="detail" />}>
      <MarketSettingsTabs />
    </Suspense>
  );
}

function MarketSettingsTabs() {
  const params = useSearchParams();
  const initial = params.get("tab");
  const [tab, setTab] = useState(initial === "subscriptions" || initial === "subscribers" || initial === "featured" ? initial : "settings");
  return (
    <div className="space-y-5">
      <PageHeader
        title="إعدادات تحقيق الدخل في السوق المفتوح"
        description="بدّل المرحلة دون تعديل برمجي: مجاني الآن، ثم حد شهري للعروض الجديدة، ثم اشتراكات يظهر أصحابها أولًا. العملاء لا يدفعون شيئًا."
      />
      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "settings", label: "المرحلة والأسعار" },
          { value: "subscriptions", label: "اشتراكات التجار" },
          { value: "subscribers", label: "المشتركون الآن" },
          { value: "featured", label: "الظهور المميز" },
        ]}
      />
      {tab === "settings" ? <SettingsTab /> : tab === "subscriptions" ? <SubscriptionsTab /> : tab === "subscribers" ? <SubscribersTab /> : <FeaturedTab />}
    </div>
  );
}

function NumberKnob({
  form,
  setForm,
  field,
}: {
  form: MarketSettings;
  setForm: (f: MarketSettings) => void;
  field: { key: keyof MarketSettings; label: string; hint: string; min: number; max: number };
}) {
  const id = `knob-${String(field.key)}`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{field.label}</Label>
      <Input
        id={id}
        data-testid={id}
        dir="ltr"
        inputMode="numeric"
        value={String(form[field.key])}
        onChange={(e) => {
          const n = Math.floor(Number(e.target.value.replace(/\D/g, "")) || field.min);
          setForm({ ...form, [field.key]: Math.min(field.max, Math.max(field.min, n)) });
        }}
      />
      {field.hint ? <p className="text-xs text-muted-foreground">{field.hint}</p> : null}
    </div>
  );
}

function SettingsTab() {
  const countries = useCountries();
  const settings = useAsync(() => marketCompleteAdmin.settings(), []);
  const [form, setForm] = useState<MarketSettings | null>(null);
  const [priceCountry, setPriceCountry] = useState("EG");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (settings.data && !form) setForm(settings.data);
  }, [settings.data, form]);
  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const { version, ...values } = form;
      // The commission percent is a profit switch: it only changes from «تحقيق الدخل» (with its readiness gates).
      delete (values as Partial<MarketSettings>).commissionPercent;
      // The response carries the new version, so a second save does not 409.
      setForm(await marketCompleteAdmin.saveSettings({ ...values, expectedVersion: version ?? undefined }));
      toast.success("تم حفظ الإعدادات");
    } catch (e) {
      toast.error(settingsSaveErrorMessage(e, apiErrorText(e)));
      // Someone else saved first: reload so the next edit starts from their values.
      if (isStaleSettingsError(e)) {
        try {
          setForm(await marketCompleteAdmin.settings());
        } catch {
          /* the toast already told the admin to reload */
        }
      }
    } finally {
      setSaving(false);
    }
  };
  if (settings.error) return <ErrorState error={settings.error} onRetry={settings.reload} />;
  if (!form) return <LoadingState variant="detail" />;
  return (
    <Section title="المرحلة والأرقام">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="phase">المرحلة (market.phase)</Label>
          <Select value={form.phase} onValueChange={(v) => setForm({ ...form, phase: v as MarketPhase })}>
            <SelectTrigger id="phase" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(MARKET_PHASE_AR) as MarketPhase[]).map((p) => (
                <SelectItem key={p} value={p}>
                  {MARKET_PHASE_AR[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            تعديل العرض مجاني دائمًا؛ الحد يحسب العروض الجديدة في الشهر الميلادي. يرى التاجر عدّاد الاستخدام فقط حين لا تكون المرحلة «مفتوح».
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="free">عروض جديدة مجانية شهريًا لغير المشتركين</Label>
          <Input id="free" dir="ltr" inputMode="numeric" value={String(form.freeOffersPerMonth)} onChange={(e) => setForm({ ...form, freeOffersPerMonth: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="rescue">إنقاذ الطلب بلا عروض بعد (ساعات نهارية في دولة الطلب)</Label>
          <Input id="rescue" dir="ltr" inputMode="decimal" value={String(form.rescueHours)} onChange={(e) => setForm({ ...form, rescueHours: Math.min(72, Math.max(1, Number(e.target.value) || 1)) })} />
          <p className="text-xs text-muted-foreground">تُحسب الساعات من 8 صباحًا إلى 10 مساءً فقط. بعدها: تنبيه للإدارة مع زر دعوة تجار، وبدائل للعميل (المتجر وسوق المستعمل).</p>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-semibold">سرعة الاستجابة</p>
          <p className="text-xs text-muted-foreground">التغيير يسري خلال دقيقة بلا نشر. القيم الضيقة جدًا قد تزعج التجار برسائل كثيرة.</p>
        </div>
        {MARKET_TIMING_FIELDS.map((f) => (
          <NumberKnob key={f.key} form={form} setForm={setForm} field={f} />
        ))}
        <div className="space-y-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={form.widenEnabled}
              onChange={(e) => setForm({ ...form, widenEnabled: e.target.checked })}
            />
            توسيع الطلبات بلا عروض كافية تلقائيًا (تجار إضافيون من نفس الدولة)
          </label>
        </div>
        {WIDEN_FIELDS.map((f) => (
          <NumberKnob key={f.key} form={form} setForm={setForm} field={f} />
        ))}
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-semibold">رابط رد التاجر بلا تسجيل</p>
          <p className="text-xs text-muted-foreground">رابط موقّع يصل التاجر مع كل طلب (واتساب وإشعار) ويرد منه بلا تطبيق. يموت بعد الرد (إلا مهلة التعديل) أو بإغلاق الطلب.</p>
        </div>
        {TRADER_LINK_FIELDS.map((f) => (
          <NumberKnob key={f.key} form={form} setForm={setForm} field={f} />
        ))}
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="traderLinkAppUrl">رابط تنزيل التطبيق في آخر صفحة الرابط</Label>
          <Input id="traderLinkAppUrl" dir="ltr" inputMode="url" placeholder="https://… (فارغ = صفحة /download)" value={form.traderLinkAppUrl ?? ""} onChange={(e) => setForm({ ...form, traderLinkAppUrl: e.target.value })} />
          <p className="text-xs text-muted-foreground">https فقط؛ أي قيمة أخرى تُتجاهل.</p>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-semibold">طلبات الواتساب والمكالمات (كونسيرج)</p>
          <p className="text-xs text-muted-foreground">رابط المتابعة الموقّع الذي يصل العميل بعد أن يفتح الأدمن طلبه، وحد أمان لعدد ما يفتحه الأدمن في الساعة.</p>
        </div>
        {CONCIERGE_FIELDS.map((f) => (
          <NumberKnob key={f.key} form={form} setForm={setForm} field={f} />
        ))}
        <div className="sm:col-span-2">
          <MarketModeBlock form={form} setForm={setForm} country={priceCountry} onCountry={setPriceCountry} countries={countries} />
        </div>
        {CHAT_FIELDS.map((f) => (
          <NumberKnob key={f.key} form={form} setForm={setForm} field={f} />
        ))}
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-semibold">الدفع والتسليم من المحادثة (السوق المُدار)</p>
          <p className="text-xs text-muted-foreground">
            التاجر بيبعت فاتورة في المحادثة، والعميل بيدفع لمونترا (محفظة أو تحويل بإيصال)، ومونترا بتأكد وتحتجز الفلوس لحد الاستلام. عمولة مونترا (حاليًا {form.commissionPercent ?? 0}%) بتتفتح من صفحة «تحقيق الدخل» مع باقي مفاتيح الربح، وبتتضاف مرة واحدة على سعر التاجر. تأكيد التحويلات والشكاوى من <Link className="underline" href="/dashboard/market-payments">مدفوعات السوق المُدار</Link>.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.paymentEnabled !== false} onChange={(e) => setForm({ ...form, paymentEnabled: e.target.checked })} />
            الدفع داخل المحادثة مفعّل
          </label>
          <NumberKnob form={form} setForm={setForm} field={{ key: "closeCommissionPercent", label: "عمولة مونترا لما نقفل السوق (٪)", hint: "بتتطبّق مع زرار «قفل السوق» من قناة السوق المُدار في تحقيق الدخل. 0 = من غير عمولة.", min: 0, max: 30 }} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-semibold">مونترا كوسيط (لكل دولة)</p>
          <p className="text-xs text-muted-foreground">
            مقفول افتراضيًا. لما يتفتح لدولة، الأدمن يقدر يسجّل عرض مورّد وصلك على واتساب، باسمه أو باسم «مونترا» بهامش. العميل بيشوف سعر البيع ورقم مونترا بس، والتاجر بيشوف سعره هو، ولا حد منهم بيشوف الهامش. الدفع بإعدادات المحفظة/التحويل الحالية. اقفله أي وقت.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-48"><CountrySelect value={priceCountry} onChange={setPriceCountry} countries={countries} /></div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.conciergeEnabled?.[priceCountry] === true} onChange={(e) => setForm({ ...form, conciergeEnabled: { ...form.conciergeEnabled, [priceCountry]: e.target.checked } })} />
              مفعّل
            </label>
            <Input className="w-32" dir="ltr" inputMode="decimal" aria-label="الهامش الافتراضي %" placeholder="هامش %" value={form.conciergeMarginPercent?.[priceCountry] != null ? String(form.conciergeMarginPercent[priceCountry]) : ""} onChange={(e) => {
              const next = { ...form.conciergeMarginPercent };
              const v = Number(e.target.value);
              if (e.target.value.trim() && Number.isFinite(v) && v >= 0) next[priceCountry] = v; else delete next[priceCountry];
              setForm({ ...form, conciergeMarginPercent: next });
            }} />
            <Input className="w-48" dir="ltr" inputMode="tel" aria-label="رقم مونترا للعميل" placeholder="رقم مونترا +20…" value={form.conciergeContactPhone?.[priceCountry] ?? ""} onChange={(e) => {
              const next = { ...form.conciergeContactPhone };
              if (e.target.value.trim()) next[priceCountry] = e.target.value; else delete next[priceCountry];
              setForm({ ...form, conciergeContactPhone: next });
            }} />
          </div>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-semibold">التجار المؤسسون</p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.priorityEnabled}
              onChange={(e) => setForm({ ...form, priorityEnabled: e.target.checked })}
            />
            أولوية وصول الطلبات الجديدة للتجار المؤسسين
          </label>
        </div>
        {FOUNDING_FIELDS.map((f) => (
          <NumberKnob key={f.key} form={form} setForm={setForm} field={f} />
        ))}
        <div className="space-y-2 sm:col-span-2">
          <Label>سعر الاشتراك الشهري لكل دولة (بعملتها)</Label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <CountrySelect value={priceCountry} onChange={setPriceCountry} countries={countries} />
            </div>
            <Input
              className="w-40"
              dir="ltr"
              inputMode="decimal"
              value={form.subscriptionPrices[priceCountry] != null ? String(form.subscriptionPrices[priceCountry]) : ""}
              placeholder="غير متاح"
              onChange={(e) => {
                const v = Number(e.target.value);
                const next = { ...form.subscriptionPrices };
                if (e.target.value.trim() && Number.isFinite(v) && v > 0) next[priceCountry] = v;
                else delete next[priceCountry];
                setForm({ ...form, subscriptionPrices: next });
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {Object.keys(form.subscriptionPrices).length
              ? Object.entries(form.subscriptionPrices).map(([c, v]) => `${c}: ${v}`).join(" · ")
              : "لا توجد أسعار: الاشتراك غير متاح في أي دولة."}{" "}
            الدفع من المحفظة بالجنيه المصري فقط؛ غيرها بالتحويل البنكي.
          </p>
        </div>
        <FeaturedSettings form={form} setForm={setForm} countries={countries} />
        <div className="sm:col-span-2">
          <Button onClick={save} disabled={saving}>
            حفظ
          </Button>
        </div>
      </div>
    </Section>
  );
}

function SubscriptionsTab() {
  const [status, setStatus] = useState("RECEIPT_SUBMITTED");
  const [page, setPage] = useState(1);
  const list = useAsync(() => marketCompleteAdmin.subscriptions({ status, page, limit: 30 }), [status, page]);
  const { prompt, dialog } = usePrompt();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  return (
    <div className="space-y-4">
      <FilterTabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={Object.entries(SUB_STATUS_AR).map(([value, label]) => ({ value, label }))} />
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<CreditCard className="size-6" />} title="لا توجد اشتراكات هنا" />
      ) : (
        <>
          <ul className="space-y-3">
            {list.data.items.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-4">
                <div className="space-y-1 text-sm">
                  <p className="font-semibold">
                    {s.referenceCode} · {money(s.amount, s.currency)} · {s.months} شهر · {s.method === "WALLET" ? "محفظة" : "تحويل بنكي"}
                  </p>
                  <p className="text-muted-foreground">
                    <Link className="hover:underline" href={`/dashboard/traders/${s.trader?.id ?? s.traderId}`}>
                      {s.trader?.companyName ?? s.traderId}
                    </Link>{" "}
                    · {s.trader?.user?.name} · <span dir="ltr">{s.trader?.user?.loginPhone ?? ""}</span> · <DateText value={s.createdAt} withTime />
                  </p>
                  {s.proofImageUrl && (
                    <a className="text-primary underline" href={s.proofImageUrl} target="_blank" rel="noopener noreferrer">
                      عرض الإيصال
                    </a>
                  )}
                  {s.rejectionReason && <p className="text-destructive">سبب الرفض: {s.rejectionReason}</p>}
                  {s.endsAt && (
                    <p>
                      ساري حتى <DateText value={s.endsAt} />
                    </p>
                  )}
                </div>
                {s.status === "RECEIPT_SUBMITTED" && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => run(() => marketCompleteAdmin.approveSubscription(s.id), "تم تفعيل الاشتراك")}>
                      تأكيد وتفعيل
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const r = await prompt({ title: "رفض الإيصال", label: "السبب (يقرؤه التاجر)", required: true, requiredMessage: "السبب مطلوب", multiline: true });
                        if (r) await run(() => marketCompleteAdmin.rejectSubscription(s.id, r), "تم الرفض");
                      }}
                    >
                      رفض
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} />
        </>
      )}
      {dialog}
    </div>
  );
}

function SubscribersTab() {
  const list = useAsync(() => marketCompleteAdmin.subscribers(), []);
  const [traderId, setTraderId] = useState("");
  const setTier = async (id: string, tier: "FREE" | "EXEMPT") => {
    try {
      await marketCompleteAdmin.setTraderTier(id, tier);
      toast.success(tier === "EXEMPT" ? "أُعفي التاجر من الحد" : "أُلغي الإعفاء");
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  return (
    <Section title="التجار المشتركون أو المعفون الآن">
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="exempt-id">إعفاء تاجر من الحد (معرّف التاجر)</Label>
          <Input id="exempt-id" dir="ltr" className="w-80" value={traderId} onChange={(e) => setTraderId(e.target.value.trim())} placeholder="uuid" />
        </div>
        <Button variant="outline" disabled={!traderId} onClick={() => void setTier(traderId, "EXEMPT")}>
          إعفاء
        </Button>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.length ? (
        <EmptyState title="لا يوجد مشتركون بعد" />
      ) : (
        <ul className="divide-y rounded-lg border">
          {list.data.map((p) => (
            <li key={p.traderId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span>
                <Link className="font-medium hover:underline" href={`/dashboard/traders/${p.traderId}`}>
                  {p.trader?.companyName ?? p.traderId}
                </Link>{" "}
                · {p.trader?.countryCode} · {p.tier === "EXEMPT" ? "معفى" : "مشترك"}
                {p.subscribedUntil && (
                  <>
                    {" "}
                    حتى <DateText value={p.subscribedUntil} />
                  </>
                )}
              </span>
              {p.tier === "EXEMPT" && (
                <Button size="sm" variant="ghost" onClick={() => void setTier(p.traderId, "FREE")}>
                  إلغاء الإعفاء
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/**
 * «وضع السوق» (market.mode): OPEN = traders are visible to customers (default); MANAGED = traders stay anonymous
 * («تاجر #N») and talk to the customer in the in-app chat, which masks phone numbers and links. Saves on its own,
 * instantly, and can be flipped back at any time. Requests already created keep the mode they were created in.
 */
function MarketModeBlock({ form, setForm, country, onCountry, countries }: { form: MarketSettings; setForm: (f: MarketSettings) => void; country: string; onCountry: (c: string) => void; countries: ReturnType<typeof useCountries> }) {
  const summary = useAsync(() => marketCompleteAdmin.managedSummary(country), [country, form.version]);
  const [busy, setBusy] = useState(false);
  const current = form.mode?.[country] === "MANAGED" ? "MANAGED" : "OPEN";
  const save = async (patch: Partial<MarketSettings>, ok: string) => {
    setBusy(true);
    try {
      const saved = await marketCompleteAdmin.saveSettings({ ...patch, expectedVersion: form.version ?? undefined });
      setForm({ ...form, mode: saved.mode, chatEnabled: saved.chatEnabled, version: saved.version });
      toast.success(ok);
    } catch (e) {
      toast.error(settingsSaveErrorMessage(e, apiErrorText(e)));
    } finally {
      setBusy(false);
    }
  };
  const apply = (next: "OPEN" | "MANAGED") => {
    if (next === current) return;
    const mode = { ...(form.mode ?? {}) };
    if (next === "MANAGED") mode[country] = "MANAGED"; else delete mode[country];
    return save({ mode }, next === "MANAGED" ? "السوق بقى مُدار: الطلبات الجديدة بتظهر للعميل بتجار مجهولين ومحادثة جوه التطبيق" : "السوق رجع مفتوح");
  };
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">وضع السوق (لكل دولة)</p>
        <StatusBadge status={current} tone={current === "MANAGED" ? "warning" : "success"} label={current === "MANAGED" ? "الحالة الآن: مُدار" : "الحالة الآن: مفتوح"} />
      </div>
      <p className="text-xs text-muted-foreground">
        <b>مفتوح</b> (الافتراضي): العميل بيشوف التاجر واسمه وبيضغط «تواصل» ويأخد رقمه. <b>مُدار</b>: نفس الطلبات والعروض، لكن العميل بيشوف العرض (السعر والتوصيل والضمان) باسم «تاجر #1» و«تاجر #2» من غير اسم ولا رقم ولا صفحة تاجر، والكلام بين الطرفين بيتم في محادثة جوه التطبيق بتحجب الأرقام والروابط والإيميلات. التبديل فوري وبترجع فيه في أي وقت. الطلبات اللي اتعملت قبل التبديل بتكمّل بالوضع اللي اتعملت بيه. الدفع والتسليم من المحادثة جاي في المرحلة التانية.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-48"><CountrySelect value={country} onChange={onCountry} countries={countries} /></div>
        <Button size="sm" variant={current === "OPEN" ? "default" : "outline"} disabled={busy || current === "OPEN"} onClick={() => apply("OPEN")}>افتح السوق</Button>
        <Button size="sm" variant={current === "MANAGED" ? "default" : "outline"} disabled={busy || current === "MANAGED"} onClick={() => apply("MANAGED")}>قفل السوق (مُدار)</Button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.chatEnabled !== false} disabled={busy} onChange={(e) => save({ chatEnabled: e.target.checked }, e.target.checked ? "المحادثة اتفتحت" : "المحادثة اتقفلت")} />
          المحادثة مفعّلة
        </label>
      </div>
      {summary.data ? (
        <p className="text-xs text-muted-foreground">
          طلبات مفتوحة دلوقتي: {summary.data.openRequests.OPEN} مفتوحة · {summary.data.openRequests.MANAGED} مُدارة · محادثات: {summary.data.threads} · رسائل: {summary.data.messages} · محاولات تبادل أرقام: {summary.data.maskAttempts}
          {" · "}<Link className="underline" href="/dashboard/market-chat">المحادثات المُدارة</Link>
        </p>
      ) : null}
    </div>
  );
}
