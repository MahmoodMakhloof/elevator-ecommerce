"use client";

import { useEffect, useState } from "react";
import { Ban, Zap, AlertTriangle } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { DateText, ErrorState, LoadingState, Section, useConfirm } from "@/components/admin";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { TRADER_WARNING } from "@/lib/market";
import { useAsync } from "@/lib/use-async";
import { MARKET_PHASE_AR, marketCompleteAdmin, type MarketPhase } from "@/lib/market-complete";
import { CategoryChips, CountryChips, CountrySelect, useCountries, useFlatCategories } from "./pickers";

interface MarketProfile {
  traderId: string;
  countryCode: string;
  countryEnabled: boolean;
  loginPhone: string | null;
  categories: Array<{ id: string; name: string; nameAr: string | null }>;
  servedCountries: string[];
  muted: { since: string; until: string | null; reason: string | null } | null;
}

/**
 * Open-market settings of one trader (admin trader page): home country,
 * categories, export countries, and mute from the market.
 */
export function TraderMarketSection({ traderId }: { traderId: string }) {
  const { data, error, loading, reload } = useAsync(
    () => apiClient.getTraderMarketProfile(traderId) as Promise<MarketProfile>,
    [traderId],
  );
  const countries = useCountries();
  const categories = useFlatCategories();
  const { confirm, confirmDialog } = useConfirm();
  const [countryCode, setCountryCode] = useState("");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [served, setServed] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [muteUntil, setMuteUntil] = useState("");

  useEffect(() => {
    if (!data) return;
    setCountryCode(data.countryCode);
    setCategoryIds(data.categories.map((c) => c.id));
    setServed(data.servedCountries);
  }, [data]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <LoadingState variant="detail" />;
  if (!data) return null;

  const save = async () => {
    setSaving(true);
    try {
      const res = await apiClient.updateTraderMarketProfile(traderId, {
        countryCode,
        interestCategoryIds: categoryIds,
        servedCountries: served.filter((c) => c !== countryCode),
      });
      toast.success("تم حفظ إعدادات السوق المفتوح");
      for (const w of res.warnings ?? []) toast(TRADER_WARNING[w] ?? w, { icon: <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" strokeWidth={1.75} />, duration: 7000 });
      reload();
    } catch (e) {
      toast.error(`تعذّر الحفظ: ${apiErrorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const mute = async () => {
    const r = await confirm({
      title: "إيقاف التاجر من السوق المفتوح؟",
      description: muteUntil
        ? `لن تصله طلبات جديدة ولن يستطيع إرسال عروض حتى ${muteUntil}.`
        : "لن تصله طلبات جديدة ولن يستطيع إرسال عروض حتى تلغي الإيقاف.",
      confirmLabel: "إيقاف",
      tone: "destructive",
      reasonRequired: true,
      reasonMinLength: 3,
      reasonLabel: "السبب",
    });
    if (!r.confirmed || !r.reason) return;
    try {
      await apiClient.muteTrader(traderId, {
        reason: r.reason,
        until: muteUntil ? new Date(`${muteUntil}T23:59:59`).toISOString() : undefined,
      });
      toast.success("تم إيقاف التاجر من السوق");
      setMuteUntil("");
      reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  const unmute = async () => {
    try {
      await apiClient.unmuteTrader(traderId);
      toast.success("عاد التاجر إلى السوق");
      reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  const mutedNow = !!data.muted && (!data.muted.until || new Date(data.muted.until) > new Date());

  return (
    <Section
      title="السوق المفتوح"
      description="الدولة والأقسام تحدد طلبات القطع التي تصل التاجر. بدون أقسام لا يصله أي طلب."
      icon={<Zap />}
    >
      {confirmDialog}
      <div className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="market-country">دولة التاجر</Label>
            <CountrySelect id="market-country" value={countryCode} onChange={setCountryCode} countries={countries} />
            {countries.find((c) => c.code === countryCode)?.isEnabled === false && (
              <p className="text-xs text-warning-text">{TRADER_WARNING.COUNTRY_DISABLED}</p>
            )}
          </div>
          <div className="space-y-1 text-sm">
            <p className="text-muted-foreground">رقم الدخول لتطبيق الأعمال</p>
            <p dir="ltr" className="text-start font-medium">{data.loginPhone ?? "— (يدخل بالبريد فقط)"}</p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>الأقسام التي يستقبل طلباتها</Label>
          <CategoryChips value={categoryIds} onChange={setCategoryIds} categories={categories} />
        </div>

        <div className="space-y-2">
          <Label>يصدّر أيضًا إلى</Label>
          <CountryChips value={served} onChange={setServed} countries={countries} exclude={countryCode} />
        </div>

        <div className="flex justify-end">
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {saving ? <ButtonLoading /> : "حفظ إعدادات السوق"}
          </Button>
        </div>

        <div className="rounded-md border p-4">
          {mutedNow ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-semibold text-destructive">
                  <Ban className="me-1 inline size-4" aria-hidden="true" />
                  موقوف من السوق منذ <DateText value={data.muted!.since} />
                  {data.muted!.until ? <> حتى <DateText value={data.muted!.until} /></> : " (بدون موعد انتهاء)"}
                </p>
                {data.muted!.reason && <p className="text-muted-foreground">السبب: {data.muted!.reason}</p>}
              </div>
              <Button type="button" variant="outline" onClick={() => void unmute()}>
                إلغاء الإيقاف
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <div className="space-y-1">
                <Label htmlFor="mute-until">إيقاف حتى (اختياري)</Label>
                <Input id="mute-until" type="date" dir="ltr" value={muteUntil} onChange={(e) => setMuteUntil(e.target.value)} className="w-44" />
              </div>
              <Button type="button" variant="destructive" onClick={() => void mute()}>
                إيقاف من السوق
              </Button>
              <p className="basis-full text-xs text-muted-foreground">
                التاجر الموقوف لا تصله طلبات جديدة ولا يستطيع إرسال عروض. عروضه الحالية تبقى ظاهرة إلا إذا أخفيتها.
              </p>
            </div>
          )}
        </div>

        <TraderMarketPlan traderId={traderId} />
      </div>
    </Section>
  );
}

/**
 * The trader's open-market plan (profit switch, COMPLETE-MARKET): phase,
 * offers used this month, subscription end, and EXEMPT (never limited).
 */
function TraderMarketPlan({ traderId }: { traderId: string }) {
  const plan = useAsync(
    () =>
      marketCompleteAdmin.traderUsage(traderId) as Promise<{
        phase: MarketPhase;
        tier: "FREE" | "SUBSCRIBED" | "EXEMPT";
        used: number;
        limit: number | null;
        subscribedUntil: string | null;
      }>,
    [traderId],
  );
  const [busy, setBusy] = useState(false);
  if (!plan.data) return null;
  const p = plan.data;
  const setTier = async (tier: "FREE" | "EXEMPT") => {
    setBusy(true);
    try {
      await marketCompleteAdmin.setTraderTier(traderId, tier);
      toast.success(tier === "EXEMPT" ? "أُعفي التاجر من الحد الشهري" : "أُلغي الإعفاء");
      plan.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4 text-sm">
      <div className="space-y-1">
        <p className="font-semibold">خطة السوق المفتوح</p>
        <p className="text-muted-foreground">
          المرحلة: {MARKET_PHASE_AR[p.phase] ?? p.phase} · عروض جديدة هذا الشهر: {p.used}
          {p.limit != null && p.tier === "FREE" ? ` من ${p.limit}` : ""} ·{" "}
          {p.tier === "EXEMPT" ? "معفى" : p.tier === "SUBSCRIBED" ? "مشترك" : "مجاني"}
          {p.subscribedUntil && (
            <>
              {" "}
              (الاشتراك حتى <DateText value={p.subscribedUntil} />)
            </>
          )}
        </p>
      </div>
      {p.tier === "EXEMPT" ? (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void setTier("FREE")}>
          إلغاء الإعفاء
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void setTier("EXEMPT")}>
          إعفاء من الحد الشهري
        </Button>
      )}
    </div>
  );
}
