"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { apiClient } from "@/lib/api/client";
import { OrderDepositRulesCard } from "@/components/settings/OrderDepositRulesCard";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import {
  Loader2,
  Save,
  Calculator,
  TrendingUp,
  Timer,
  ShieldCheck,
  Award,
} from "lucide-react";

interface CommissionBand {
  upTo: number | null;
  rate: number;
}

interface PricingSettings {
  commissionBands?: CommissionBand[];
  commissionBandsActive?: boolean;
  commissionRate: number;
  commissionRatePercent: number;
  commissionMaxCap: number;
  minimumMarginRate?: number;
  minimumMarginRatePercent?: number;
  projectCommissionRate?: number;
  projectCommissionRatePercent?: number;
  cabinCommissionRatePercent?: number;
  creditLimitDefault?: number;
  cabinDepositPercent?: number;
  cabinDepositPercentDisplay?: number;
  returnWindowDays?: number;
  listingStaleDays?: number;
  reliabilityMinScore?: number;
  loyaltyEnabled?: boolean;
  loyaltyWindowDays?: number;
  loyaltySilverThreshold?: number;
  loyaltyGoldThreshold?: number;
  loyaltySilverDiscountPercent?: number;
  loyaltyGoldDiscountPercent?: number;
  loyaltyMarginGuardPercent?: number;
  loyaltyMonthlyCap?: number;
  currency: string;
  examples: Array<{
    supplierPrice: number;
    commission: number;
    effectiveRatePercent?: number;
    minimumRequired?: number;
    finalPrice: number;
  }>;
  updatedAt?: string;
}

/** Editable band row: rate kept in percent points for the inputs. */
interface BandRow {
  upTo: string; // "" for the last (open-ended) band
  ratePercent: string;
}

const PREVIEW_PRICES = [10000, 50000, 100000, 300000, 500000];

/** Marginal (tax-bracket style) commission — mirrors backend calculateBandedCommission. */
function bandedCommission(supplierPrice: number, bands: CommissionBand[]): number {
  let commission = 0;
  let previousUpTo = 0;
  for (const band of bands) {
    const ceiling = band.upTo ?? Infinity;
    const sliceEnd = Math.min(supplierPrice, ceiling);
    if (sliceEnd > previousUpTo) commission += (sliceEnd - previousUpTo) * band.rate;
    if (supplierPrice <= ceiling) break;
    previousUpTo = ceiling;
  }
  return commission;
}

/** Parse editor rows → bands; returns error string or the parsed bands. */
function parseBandRows(rows: BandRow[]): { bands?: CommissionBand[]; error?: string } {
  if (rows.length === 0) return { error: "يجب إضافة شريحة واحدة على الأقل" };
  const bands: CommissionBand[] = [];
  let previousUpTo = 0;
  for (let i = 0; i < rows.length; i++) {
    const isLast = i === rows.length - 1;
    const rate = parseFloat(rows[i].ratePercent);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      return { error: `الشريحة رقم ${i + 1}: يجب أن تكون النسبة بين 0 و100 (%)` };
    }
    if (isLast) {
      bands.push({ upTo: null, rate: rate / 100 });
    } else {
      const upTo = parseFloat(rows[i].upTo);
      if (isNaN(upTo) || upTo <= 0) {
        return { error: `الشريحة رقم ${i + 1}: يجب أن يكون الحد الأعلى مبلغًا موجبًا (ج.م)` };
      }
      if (upTo <= previousUpTo) {
        return { error: `الشريحة رقم ${i + 1}: يجب أن يكون الحد الأعلى أكبر من الشريحة السابقة (${previousUpTo.toLocaleString("ar-EG")} ج.م)` };
      }
      bands.push({ upTo, rate: rate / 100 });
      previousUpTo = upTo;
    }
  }
  return { bands };
}

type ApiErrorPayload = {
  message?: string;
};

export default function PricingSettingsPage() {
  const [settings, setSettings] = useState<PricingSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [commissionRate, setCommissionRate] = useState("");
  const [commissionMaxCap, setCommissionMaxCap] = useState("");
  const [minimumMarginRate, setMinimumMarginRate] = useState("");
  const [supplierTimeoutMinutes, setSupplierTimeoutMinutes] = useState("");
  const [savingTimeout, setSavingTimeout] = useState(false);

  // Marketplace & credit policy settings
  const [projectCommissionRate, setProjectCommissionRate] = useState("");
  const [cabinCommissionRate, setCabinCommissionRate] = useState("");
  const [creditLimitDefault, setCreditLimitDefault] = useState("");
  const [cabinDepositPercent, setCabinDepositPercent] = useState("");
  const [returnWindowDays, setReturnWindowDays] = useState("");
  const [listingStaleDays, setListingStaleDays] = useState("");
  const [reliabilityMinScore, setReliabilityMinScore] = useState("");
  const [savingPolicies, setSavingPolicies] = useState(false);

  // Degressive commission bands editor
  const [bandRows, setBandRows] = useState<BandRow[]>([]);
  const [savingBands, setSavingBands] = useState(false);

  // Loyalty program settings
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(false);
  const [loyaltyWindowDays, setLoyaltyWindowDays] = useState("");
  const [loyaltySilverThreshold, setLoyaltySilverThreshold] = useState("");
  const [loyaltyGoldThreshold, setLoyaltyGoldThreshold] = useState("");
  const [loyaltySilverDiscount, setLoyaltySilverDiscount] = useState("");
  const [loyaltyGoldDiscount, setLoyaltyGoldDiscount] = useState("");
  const [loyaltyMarginGuard, setLoyaltyMarginGuard] = useState("");
  const [loyaltyMonthlyCap, setLoyaltyMonthlyCap] = useState("");
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const [pricing, system] = await Promise.all([
        apiClient.getAdminPricingSettings(),
        apiClient.getSystemSettings(),
      ]);

      setSettings(pricing);
      setCommissionRate((pricing.commissionRatePercent || 3).toString());
      setCommissionMaxCap((pricing.commissionMaxCap || 1000).toString());
      setMinimumMarginRate((pricing.minimumMarginRatePercent || 1).toString());
      setProjectCommissionRate(
        (pricing.projectCommissionRatePercent ?? 3).toString()
      );
      setCabinCommissionRate(
        (pricing.cabinCommissionRatePercent ?? 4).toString()
      );
      setCreditLimitDefault((pricing.creditLimitDefault ?? 0).toString());
      setCabinDepositPercent(
        (
          pricing.cabinDepositPercentDisplay ??
          (pricing.cabinDepositPercent ?? 0) * 100
        ).toString()
      );
      setReturnWindowDays((pricing.returnWindowDays ?? 14).toString());
      setListingStaleDays((pricing.listingStaleDays ?? 0).toString());
      setReliabilityMinScore((pricing.reliabilityMinScore ?? 0).toString());

      setLoyaltyEnabled(pricing.loyaltyEnabled ?? false);
      setLoyaltyWindowDays((pricing.loyaltyWindowDays ?? 90).toString());
      setLoyaltySilverThreshold(
        (pricing.loyaltySilverThreshold ?? 50000).toString()
      );
      setLoyaltyGoldThreshold(
        (pricing.loyaltyGoldThreshold ?? 150000).toString()
      );
      setLoyaltySilverDiscount(
        (pricing.loyaltySilverDiscountPercent ?? 1).toString()
      );
      setLoyaltyGoldDiscount(
        (pricing.loyaltyGoldDiscountPercent ?? 2).toString()
      );
      setLoyaltyMarginGuard(
        (pricing.loyaltyMarginGuardPercent ?? 50).toString()
      );
      setLoyaltyMonthlyCap((pricing.loyaltyMonthlyCap ?? 5000).toString());

      const bands: CommissionBand[] =
        pricing.commissionBands && pricing.commissionBands.length > 0
          ? pricing.commissionBands
          : [
              { upTo: 25000, rate: 0.05 },
              { upTo: 100000, rate: 0.03 },
              { upTo: null, rate: 0.015 },
            ];
      setBandRows(
        bands.map((b) => ({
          upTo: b.upTo === null ? "" : b.upTo.toString(),
          ratePercent: (b.rate * 100).toString(),
        }))
      );

      try {
        const ordersSettings: Array<{
          key: string;
          value: string;
          label?: string;
          description?: string;
        }> = system?.orders || [];
        const timeoutSetting = ordersSettings.find(
          (s) => s.key === "supplier_accept_timeout_minutes"
        );
        setSupplierTimeoutMinutes(timeoutSetting?.value || "30");
      } catch {
        setSupplierTimeoutMinutes("30");
      }
    } catch (error: unknown) {
      console.error("Error fetching pricing settings:", error);
      let message = "تعذر تحميل الإعدادات";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      const rateValue = parseFloat(commissionRate);
      const capValue = parseFloat(commissionMaxCap);
      const marginValue = parseFloat(minimumMarginRate);

      if (isNaN(rateValue) || rateValue < 0 || rateValue > 100) {
        toast.error("يجب أن تكون نسبة العمولة بين 0 و100");
        return;
      }

      if (isNaN(capValue) || capValue < 0) {
        toast.error("يجب أن يكون الحد الأقصى للعمولة أكبر من 0");
        return;
      }

      if (isNaN(marginValue) || marginValue < 0 || marginValue > 100) {
        toast.error("يجب أن تكون نسبة الهامش الأدنى بين 0 و100");
        return;
      }

      await apiClient.updateAdminPricingSettings({
        commissionRate: rateValue / 100, // Convert percentage to decimal
        commissionMaxCap: capValue,
        minimumMarginRate: marginValue / 100, // Convert percentage to decimal
      });

      toast.success("تم تحديث إعدادات التسعير بنجاح");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving pricing settings:", error);
      let message = "تعذر حفظ الإعدادات";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBands = async () => {
    const parsed = parseBandRows(bandRows);
    if (parsed.error || !parsed.bands) {
      toast.error(parsed.error || "الشرائح غير صالحة");
      return;
    }
    try {
      setSavingBands(true);
      await apiClient.updateAdminPricingSettings({ commissionBands: parsed.bands });
      toast.success("تم تحديث شرائح العمولة");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving commission bands:", error);
      let message = "تعذر حفظ شرائح العمولة";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSavingBands(false);
    }
  };

  const handleSavePolicies = async () => {
    try {
      setSavingPolicies(true);

      const projectRateValue = parseFloat(projectCommissionRate);
      const cabinRateValue = parseFloat(cabinCommissionRate);
      const creditLimitValue = parseFloat(creditLimitDefault);
      const depositValue = parseFloat(cabinDepositPercent);
      const returnWindowValue = parseInt(returnWindowDays, 10);
      const staleDaysValue = parseInt(listingStaleDays, 10);
      const minScoreValue = parseFloat(reliabilityMinScore);

      if (
        isNaN(projectRateValue) ||
        projectRateValue < 0 ||
        projectRateValue > 100
      ) {
        toast.error("يجب أن تكون نسبة عمولة المشاريع بين 0 و100");
        return;
      }

      if (isNaN(cabinRateValue) || cabinRateValue < 0 || cabinRateValue > 100) {
        toast.error("يجب أن تكون نسبة عمولة الكبائن بين 0 و100");
        return;
      }

      if (isNaN(creditLimitValue) || creditLimitValue < 0) {
        toast.error("يجب ألا يقل الحد الائتماني الافتراضي عن 0");
        return;
      }

      if (isNaN(depositValue) || depositValue < 0 || depositValue > 100) {
        toast.error("يجب أن تكون نسبة عربون الكبائن بين 0 و100");
        return;
      }

      if (
        isNaN(returnWindowValue) ||
        returnWindowValue < 1 ||
        returnWindowValue > 60
      ) {
        toast.error("يجب أن تكون فترة الإرجاع بين يوم و60 يومًا");
        return;
      }

      if (isNaN(staleDaysValue) || staleDaysValue < 0) {
        toast.error("يجب ألا تقل مدة تقادم العروض عن 0");
        return;
      }

      if (isNaN(minScoreValue) || minScoreValue < 0 || minScoreValue > 100) {
        toast.error("يجب أن يكون الحد الأدنى للموثوقية بين 0 و100");
        return;
      }

      await apiClient.updateAdminPricingSettings({
        projectCommissionRate: projectRateValue / 100, // Convert percentage to fraction
        cabinCommissionRate: cabinRateValue, // Percent points as-is
        creditLimitDefault: creditLimitValue,
        cabinDepositPercent: depositValue / 100, // Convert percentage to fraction
        returnWindowDays: returnWindowValue,
        listingStaleDays: staleDaysValue,
        reliabilityMinScore: minScoreValue,
      });

      toast.success("تم تحديث سياسات السوق والائتمان بنجاح");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving marketplace policies:", error);
      let message = "تعذر حفظ الإعدادات";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleSaveLoyalty = async () => {
    try {
      setSavingLoyalty(true);

      const windowValue = parseInt(loyaltyWindowDays, 10);
      const silverThresholdValue = parseFloat(loyaltySilverThreshold);
      const goldThresholdValue = parseFloat(loyaltyGoldThreshold);
      const silverDiscountValue = parseFloat(loyaltySilverDiscount);
      const goldDiscountValue = parseFloat(loyaltyGoldDiscount);
      const marginGuardValue = parseFloat(loyaltyMarginGuard);
      const monthlyCapValue = parseFloat(loyaltyMonthlyCap);

      if (isNaN(windowValue) || windowValue < 7 || windowValue > 365) {
        toast.error("يجب أن تكون فترة الولاء بين 7 و365 يومًا");
        return;
      }

      if (isNaN(silverThresholdValue) || silverThresholdValue < 0) {
        toast.error("يجب ألا يقل الحد الفضي عن 0");
        return;
      }

      if (isNaN(goldThresholdValue) || goldThresholdValue < 0) {
        toast.error("يجب ألا يقل الحد الذهبي عن 0");
        return;
      }

      if (goldThresholdValue <= silverThresholdValue) {
        toast.error("يجب أن يكون الحد الذهبي أكبر من الحد الفضي");
        return;
      }

      if (
        isNaN(silverDiscountValue) ||
        silverDiscountValue < 0 ||
        silverDiscountValue > 20
      ) {
        toast.error("يجب أن يكون الخصم الفضي بين 0 و20");
        return;
      }

      if (
        isNaN(goldDiscountValue) ||
        goldDiscountValue < 0 ||
        goldDiscountValue > 20
      ) {
        toast.error("يجب أن يكون الخصم الذهبي بين 0 و20");
        return;
      }

      if (isNaN(marginGuardValue) || marginGuardValue < 0 || marginGuardValue > 100) {
        toast.error("يجب أن تكون نسبة حماية الهامش بين 0 و100");
        return;
      }

      if (isNaN(monthlyCapValue) || monthlyCapValue < 0) {
        toast.error("يجب ألا يقل السقف الشهري عن 0");
        return;
      }

      await apiClient.updateAdminPricingSettings({
        loyaltyEnabled,
        loyaltyWindowDays: windowValue,
        loyaltySilverThreshold: silverThresholdValue,
        loyaltyGoldThreshold: goldThresholdValue,
        loyaltySilverDiscount: silverDiscountValue / 100, // Convert percentage to fraction
        loyaltyGoldDiscount: goldDiscountValue / 100, // Convert percentage to fraction
        loyaltyMarginGuard: marginGuardValue / 100, // Convert percentage to fraction
        loyaltyMonthlyCap: monthlyCapValue,
      });

      toast.success("تم تحديث إعدادات برنامج الولاء بنجاح");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving loyalty settings:", error);
      let message = "تعذر حفظ الإعدادات";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSavingLoyalty(false);
    }
  };

  const handleSaveTimeout = async () => {
    try {
      setSavingTimeout(true);
      const minutes = parseInt(supplierTimeoutMinutes, 10);
      if (isNaN(minutes) || minutes <= 0) {
        toast.error("يجب أن تكون المهلة عددًا موجبًا من الدقائق");
        return;
      }

      await apiClient.updateSystemSettings([
        {
          key: "supplier_accept_timeout_minutes",
          value: String(minutes),
        },
      ]);

      toast.success("تم تحديث مهلة المورد بنجاح");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving supplier timeout:", error);
      let message = "تعذر حفظ الإعداد";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSavingTimeout(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">إعدادات التسعير</h1>
        <p className="text-muted-foreground mt-2">
          ضبط نسب العمولة وقواعد تسعير المنصة
        </p>
      </div>

      {/* Degressive Commission Bands — primary spare-parts scheme */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            شرائح العمولة التنازلية
            {settings?.commissionBandsActive === false && (
              <span className="text-xs font-semibold text-destructive bg-destructive/10 px-2 py-0.5 rounded">
                غير نشطة — تُستخدم النسبة الثابتة السابقة
              </span>
            )}
          </CardTitle>
          <CardDescription>
            تُطبق الشرائح على سعر المورد لكل صنف: تسري نسبة كل شريحة على الجزء الواقع داخلها فقط، فتدفع الطلبات الكبيرة عمولة إجمالية أعلى بنسبة فعلية أقل.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            {bandRows.map((row, i) => {
              const isLast = i === bandRows.length - 1;
              const from =
                i === 0 ? 0 : parseFloat(bandRows[i - 1].upTo) || 0;
              return (
                <div key={i} className="flex flex-wrap items-end gap-3">
                  <div className="w-36">
                    {i === 0 && (
                      <Label className="text-xs text-muted-foreground">
                        من (ج.م)
                      </Label>
                    )}
                    <Input value={from.toLocaleString("ar-EG")} disabled />
                  </div>
                  <div className="w-40">
                    {i === 0 && (
                      <Label className="text-xs text-muted-foreground">
                        حتى (ج.م)
                      </Label>
                    )}
                    {isLast ? (
                      <Input value="∞ (بدون حد)" disabled />
                    ) : (
                      <Input
                        type="number"
                        min="1"
                        step="1000"
                        value={row.upTo}
                        onChange={(e) =>
                          setBandRows((rows) =>
                            rows.map((r, j) =>
                              j === i ? { ...r, upTo: e.target.value } : r
                            )
                          )
                        }
                        placeholder="25000"
                      />
                    )}
                  </div>
                  <div className="w-32">
                    {i === 0 && (
                      <Label className="text-xs text-muted-foreground">
                        النسبة (%)
                      </Label>
                    )}
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={row.ratePercent}
                      onChange={(e) =>
                        setBandRows((rows) =>
                          rows.map((r, j) =>
                            j === i ? { ...r, ratePercent: e.target.value } : r
                          )
                        )
                      }
                      placeholder="5"
                    />
                  </div>
                  {!isLast && bandRows.length > 2 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() =>
                        setBandRows((rows) => rows.filter((_, j) => j !== i))
                      }
                    >
                      إزالة
                    </Button>
                  )}
                </div>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setBandRows((rows) => {
                  const lastFinite = rows.length > 1 ? parseFloat(rows[rows.length - 2].upTo) || 0 : 0;
                  const inserted: BandRow = {
                    upTo: (lastFinite * 2 || 25000).toString(),
                    ratePercent: rows[rows.length - 1]?.ratePercent || "3",
                  };
                  return [...rows.slice(0, -1), inserted, rows[rows.length - 1]];
                })
              }
            >
              + إضافة شريحة
            </Button>
          </div>

          {/* Live preview */}
          {(() => {
            const parsed = parseBandRows(bandRows);
            if (parsed.error) {
              return (
                <p className="text-sm text-destructive">{parsed.error}</p>
              );
            }
            const bands = parsed.bands!;
            return (
              <div className="pt-4 border-t">
                <p className="text-sm font-medium mb-2">
                  معاينة مباشرة — العمولة حسب سعر المورد:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {PREVIEW_PRICES.map((price) => {
                    const c = bandedCommission(price, bands);
                    return (
                      <div
                        key={price}
                        className="bg-muted rounded-md p-3 text-center"
                      >
                        <p className="text-xs text-muted-foreground">
                          {price.toLocaleString("ar-EG")} ج.م
                        </p>
                        <p className="text-lg font-bold text-primary">
                          {Math.round(c).toLocaleString("ar-EG")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {((c / price) * 100).toFixed(2)}% نسبة فعلية
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <Button onClick={handleSaveBands} disabled={savingBands}>
            {savingBands ? (
              <>
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
                جارٍ الحفظ...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 me-2" />
                حفظ شرائح العمولة
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Settings Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="h-5 w-5" />
              العمولة الثابتة السابقة (بديل احتياطي)
            </CardTitle>
            <CardDescription>
              تُستخدم فقط عندما تكون الشرائح أعلاه فارغة أو غير صالحة
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="commissionRate">نسبة العمولة (%)</Label>
              <Input
                id="commissionRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                placeholder="3.0"
              />
              <p className="text-xs text-muted-foreground">
                نسبة من سعر المورد تُحسب كعمولة (مثل 3 لنسبة 3%)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="commissionMaxCap">
                الحد الأقصى للعمولة (ج.م)
              </Label>
              <Input
                id="commissionMaxCap"
                type="number"
                step="1"
                min="0"
                value={commissionMaxCap}
                onChange={(e) => setCommissionMaxCap(e.target.value)}
                placeholder="1000"
              />
              <p className="text-xs text-muted-foreground">
                الحد الأقصى للعمولة لكل وحدة بالجنيه المصري
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="minimumMarginRate">
                الحد الأدنى لهامش الربح (%)
              </Label>
              <Input
                id="minimumMarginRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={minimumMarginRate}
                onChange={(e) => setMinimumMarginRate(e.target.value)}
                placeholder="1.0"
              />
              <p className="text-xs text-muted-foreground">
                نسبة الهامش الأدنى لضمان زيادة سعر البيع على سعر المورد (مثل 1 لنسبة 1%)
              </p>
            </div>

            <Button onClick={handleSave} disabled={saving} className="w-full">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 me-2 animate-spin" />
                  جارٍ الحفظ...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 me-2" />
                  حفظ الإعدادات
                </>
              )}
            </Button>

            {settings?.updatedAt && (
              <p className="text-xs text-muted-foreground text-center">
                آخر تحديث: {new Date(settings.updatedAt).toLocaleString("ar-EG")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Current Settings Display */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              الإعدادات الحالية
            </CardTitle>
            <CardDescription>
              إعدادات العمولة المطبقة على جميع حسابات الأسعار
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  نسبة العمولة
                </p>
                <p className="text-2xl font-bold text-primary">
                  {settings?.commissionRatePercent}%
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  الحد الأقصى
                </p>
                <p className="text-2xl font-bold text-primary">
                  {settings?.commissionMaxCap} ج.م
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  الهامش الأدنى
                </p>
                <p className="text-2xl font-bold text-primary">
                  {settings?.minimumMarginRatePercent || 1}%
                </p>
              </div>
            </div>

            <div className="pt-4 border-t">
              <p className="text-sm font-medium mb-2">معادلة التسعير:</p>
              <div className="bg-muted p-3 rounded-md space-y-1 text-sm font-mono">
                {settings?.commissionBandsActive !== false &&
                settings?.commissionBands?.length ? (
                  <>
                    <div>العمولة = الشرائح:</div>
                    {settings.commissionBands.map((b, i) => {
                      const from =
                        i === 0
                          ? 0
                          : settings.commissionBands![i - 1].upTo || 0;
                      return (
                        <div key={i} className="ps-4">
                          {from.toLocaleString("ar-EG")} →{" "}
                          {b.upTo === null ? "∞" : b.upTo.toLocaleString("ar-EG")} ج.م : {(b.rate * 100).toFixed(2)}%
                        </div>
                      );
                    })}
                  </>
                ) : (
                  <>
                    <div>العمولة = الحد الأدنى (</div>
                    <div className="ps-4">
                      سعر المورد × {settings?.commissionRatePercent}%,
                    </div>
                    <div className="ps-4">{settings?.commissionMaxCap} ج.م</div>
                    <div>)</div>
                  </>
                )}
                <div className="pt-2 border-t border-border mt-2">
                  السعر الأولي = سعر المورد + العمولة
                </div>
                <div className="pt-2 border-t border-border mt-2">
                  الحد الأدنى المطلوب = سعر المورد × (1 + {settings?.minimumMarginRatePercent || 1}%)
                </div>
                <div className="pt-2 border-t border-border mt-2 font-bold">
                  السعر النهائي = الأكبر (السعر الأولي، الحد الأدنى المطلوب)
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Marketplace & Credit Policies */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            سياسات السوق والائتمان
          </CardTitle>
          <CardDescription>
            ضبط عمولات المشاريع والكبائن وائتمان التجار والعربون وحدود الثقة
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="projectCommissionRate">
                نسبة عمولة المشاريع (%)
              </Label>
              <Input
                id="projectCommissionRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={projectCommissionRate}
                onChange={(e) => setProjectCommissionRate(e.target.value)}
                placeholder="3.0"
              />
              <p className="text-xs text-muted-foreground">
                نسبة العمولة المطبقة على طلبات مشاريع المصاعد
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cabinCommissionRate">
                نسبة عمولة الكبائن (%)
              </Label>
              <Input
                id="cabinCommissionRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={cabinCommissionRate}
                onChange={(e) => setCabinCommissionRate(e.target.value)}
                placeholder="4.0"
              />
              <p className="text-xs text-muted-foreground">
                نسبة العمولة المطبقة على طلبات الكبائن المخصصة
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="creditLimitDefault">
                الحد الائتماني الافتراضي (ج.م)
              </Label>
              <Input
                id="creditLimitDefault"
                type="number"
                step="1"
                min="0"
                value={creditLimitDefault}
                onChange={(e) => setCreditLimitDefault(e.target.value)}
                placeholder="0"
              />
              <p className="text-xs text-muted-foreground">
                الحد الأقصى لرصيد العمولات غير المدفوعة لكل تاجر؛ 0 يلغي الحد
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cabinDepositPercent">عربون الكبائن (%)</Label>
              <Input
                id="cabinDepositPercent"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={cabinDepositPercent}
                onChange={(e) => setCabinDepositPercent(e.target.value)}
                placeholder="20"
              />
              <p className="text-xs text-muted-foreground">
                العربون المطلوب مقدمًا من العملاء لطلبات الكبائن
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="returnWindowDays">فترة الإرجاع (أيام)</Label>
              <Input
                id="returnWindowDays"
                type="number"
                step="1"
                min="1"
                max="60"
                value={returnWindowDays}
                onChange={(e) => setReturnWindowDays(e.target.value)}
                placeholder="14"
              />
              <p className="text-xs text-muted-foreground">
                عدد الأيام بعد التسليم التي يمكن خلالها طلب إرجاع (1–60)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="listingStaleDays">مدة تقادم العروض (أيام)</Label>
              <Input
                id="listingStaleDays"
                type="number"
                step="1"
                min="0"
                value={listingStaleDays}
                onChange={(e) => setListingStaleDays(e.target.value)}
                placeholder="30"
              />
              <p className="text-xs text-muted-foreground">
                تُعلّم العروض التي لم تُحدّث خلال هذه المدة كقديمة؛ 0 يلغي التحقق
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reliabilityMinScore">
                الحد الأدنى للموثوقية
              </Label>
              <Input
                id="reliabilityMinScore"
                type="number"
                step="1"
                min="0"
                max="100"
                value={reliabilityMinScore}
                onChange={(e) => setReliabilityMinScore(e.target.value)}
                placeholder="50"
              />
              <p className="text-xs text-muted-foreground">
                يُستبعد التجار الأقل من هذه الدرجة (0–100) من الإسناد التلقائي
              </p>
            </div>
          </div>

          <Button
            onClick={handleSavePolicies}
            disabled={savingPolicies}
            className="w-full"
          >
            {savingPolicies ? (
              <>
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
                جارٍ الحفظ...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 me-2" />
                حفظ السياسات
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <OrderDepositRulesCard />

      {/* Loyalty Program */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5" />
            برنامج الولاء (مكافآت العملاء)
          </CardTitle>
          <CardDescription>
            خصومات متدرجة للعملاء المتكررين حسب قيمة الطلبات المسلمة خلال فترة متحركة
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="loyaltyEnabled">مفعّل</Label>
              <div className="flex items-center gap-2 h-10">
                <Checkbox
                  id="loyaltyEnabled"
                  checked={loyaltyEnabled}
                  onCheckedChange={(checked) =>
                    setLoyaltyEnabled(checked === true)
                  }
                />
                <span className="text-sm">
                  {loyaltyEnabled ? "تشغيل" : "إيقاف"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                تفعيل الخصومات المتدرجة للعملاء
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltyWindowDays">الفترة (أيام)</Label>
              <Input
                id="loyaltyWindowDays"
                type="number"
                step="1"
                min="7"
                max="365"
                value={loyaltyWindowDays}
                onChange={(e) => setLoyaltyWindowDays(e.target.value)}
                placeholder="90"
              />
              <p className="text-xs text-muted-foreground">
                الفترة المتحركة لقيمة الطلبات المسلمة المستخدمة لتحديد المستوى
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltySilverThreshold">
                الحد الفضي (ج.م)
              </Label>
              <Input
                id="loyaltySilverThreshold"
                type="number"
                step="1"
                min="0"
                value={loyaltySilverThreshold}
                onChange={(e) => setLoyaltySilverThreshold(e.target.value)}
                placeholder="50000"
              />
              <p className="text-xs text-muted-foreground">
                قيمة الطلبات المسلمة المطلوبة للمستوى الفضي
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltyGoldThreshold">
                الحد الذهبي (ج.م)
              </Label>
              <Input
                id="loyaltyGoldThreshold"
                type="number"
                step="1"
                min="0"
                value={loyaltyGoldThreshold}
                onChange={(e) => setLoyaltyGoldThreshold(e.target.value)}
                placeholder="150000"
              />
              <p className="text-xs text-muted-foreground">
                قيمة الطلبات المسلمة المطلوبة للمستوى الذهبي
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltySilverDiscount">
                الخصم الفضي (%)
              </Label>
              <Input
                id="loyaltySilverDiscount"
                type="number"
                step="0.01"
                min="0"
                max="20"
                value={loyaltySilverDiscount}
                onChange={(e) => setLoyaltySilverDiscount(e.target.value)}
                placeholder="1"
              />
              <p className="text-xs text-muted-foreground">
                الخصم المطبق على طلبات عملاء المستوى الفضي
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltyGoldDiscount">الخصم الذهبي (%)</Label>
              <Input
                id="loyaltyGoldDiscount"
                type="number"
                step="0.01"
                min="0"
                max="20"
                value={loyaltyGoldDiscount}
                onChange={(e) => setLoyaltyGoldDiscount(e.target.value)}
                placeholder="2"
              />
              <p className="text-xs text-muted-foreground">
                الخصم المطبق على طلبات عملاء المستوى الذهبي
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltyMarginGuard">حماية الهامش (%)</Label>
              <Input
                id="loyaltyMarginGuard"
                type="number"
                step="1"
                min="0"
                max="100"
                value={loyaltyMarginGuard}
                onChange={(e) => setLoyaltyMarginGuard(e.target.value)}
                placeholder="50"
              />
              <p className="text-xs text-muted-foreground">
                حد يحمي من الخسارة: لا يتجاوز الخصم هذه النسبة من هامش ربح المنصة للطلب
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loyaltyMonthlyCap">السقف الشهري (ج.م)</Label>
              <Input
                id="loyaltyMonthlyCap"
                type="number"
                step="1"
                min="0"
                value={loyaltyMonthlyCap}
                onChange={(e) => setLoyaltyMonthlyCap(e.target.value)}
                placeholder="5000"
              />
              <p className="text-xs text-muted-foreground">
                أقصى خصم لكل عميل في الشهر؛ 0 يلغي السقف
              </p>
            </div>
          </div>

          {/* Live example */}
          {(() => {
            const exampleOrder = 50000;
            const exampleMargin = 2000;
            const goldPct = parseFloat(loyaltyGoldDiscount);
            const guardPct = parseFloat(loyaltyMarginGuard);
            if (isNaN(goldPct) || isNaN(guardPct)) return null;
            const discount = Math.min(
              exampleOrder * (goldPct / 100),
              exampleMargin * (guardPct / 100)
            );
            return (
              <p className="text-xs text-muted-foreground pt-2 border-t">
                مثال: عميل ذهبي يطلب بقيمة{" "}
                {exampleOrder.toLocaleString("ar-EG")} ج.م وهامش ربح{" "}
                {exampleMargin.toLocaleString("ar-EG")} ج.م يحصل على الأقل من (
                {goldPct}%، نسبة الحماية × الهامش) ={" "}
                <span className="font-semibold text-foreground">
                  {Math.round(discount).toLocaleString("ar-EG")} ج.م
                </span>{" "}
                خصمًا
              </p>
            );
          })()}

          <Button
            onClick={handleSaveLoyalty}
            disabled={savingLoyalty}
            className="w-full"
          >
            {savingLoyalty ? (
              <>
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
                جارٍ الحفظ...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 me-2" />
                حفظ إعدادات الولاء
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Supplier Assignment Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Timer className="h-5 w-5" />
            مهلة إسناد المورد
          </CardTitle>
          <CardDescription>
            حدد مهلة قبول المورد للطلب قبل الانتقال إلى المورد التالي
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 max-w-md">
            <Label htmlFor="supplierTimeoutMinutes">المهلة (دقائق)</Label>
            <Input
              id="supplierTimeoutMinutes"
              type="number"
              min="1"
              step="1"
              value={supplierTimeoutMinutes}
              onChange={(e) => setSupplierTimeoutMinutes(e.target.value)}
              placeholder="30"
            />
            <p className="text-xs text-muted-foreground">
              بعد انتهاء المهلة، يحاول النظام الإسناد تلقائيًا إلى أفضل مورد تالٍ.
            </p>
          </div>

          <Button
            onClick={handleSaveTimeout}
            disabled={savingTimeout}
            className="w-full max-w-md"
          >
            {savingTimeout ? (
              <>
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
                جارٍ الحفظ...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 me-2" />
                حفظ المهلة
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Examples */}
      <Card>
        <CardHeader>
          <CardTitle>أمثلة التسعير</CardTitle>
          <CardDescription>
            شاهد حساب العمولة لأسعار موردين مختلفة
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-start p-2 font-medium">سعر المورد</th>
                  <th className="text-start p-2 font-medium">
                    العمولة ({settings?.commissionRatePercent}%)
                  </th>
                  <th className="text-start p-2 font-medium">الحد الأدنى المطلوب</th>
                  <th className="text-start p-2 font-medium">السعر النهائي</th>
                  <th className="text-start p-2 font-medium">ربحك</th>
                </tr>
              </thead>
              <tbody>
                {settings?.examples.map((example, idx) => {
                  const isCapped =
                    example.commission >= (settings?.commissionMaxCap || 0);
                  const initialPrice = example.supplierPrice + example.commission;
                  const isMinimumApplied = example.finalPrice > initialPrice;
                  const profit = example.finalPrice - example.supplierPrice;
                  return (
                    <tr key={idx} className="border-b hover:bg-muted/50">
                      <td className="p-2 font-medium">
                        {example.supplierPrice.toLocaleString("ar-EG")} ج.م
                      </td>
                      <td className="p-2">
                        {example.commission.toLocaleString("ar-EG")} ج.م
                        {isCapped && (
                          <span className="text-orange-600 ms-1">⚠️</span>
                        )}
                      </td>
                      <td className="p-2">
                        {example.minimumRequired ? (
                          <span className={isMinimumApplied ? "text-blue-600 font-medium" : "text-muted-foreground"}>
                            {example.minimumRequired.toLocaleString("ar-EG")} ج.م
                            {isMinimumApplied && " ✓"}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="p-2 font-bold">
                        {example.finalPrice.toLocaleString("ar-EG")} ج.م
                      </td>
                      <td className="p-2 text-primary font-bold">
                        {profit.toLocaleString("ar-EG")} ج.م
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            ⚠️ = العمولة وصلت للحد الأقصى، ✓ = تم تطبيق الهامش الأدنى لضمان الربح
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
