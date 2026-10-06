"use client";

import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Calculator, Loader2, Save } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState, ResponsiveTable, type ResponsiveColumn } from "@/components/admin";

/**
 * Rate card for the storefront's elevator price calculator
 * (montralift.com/elevator-price-calculator). Stored as the
 * `elevator_calculator_rates` system setting; the backend validates it and
 * the storefront shows a price only for cells filled here — a blank cell
 * means "اطلب عرض سعر" for that choice, never a made-up number.
 */
export const CALCULATOR_RATES_KEY = "elevator_calculator_rates";

const TIERS = [
  { id: "ECONOMY", label: "اقتصادي", hint: "صيني / محلي" },
  { id: "STANDARD", label: "متوسط", hint: "تركي" },
  { id: "PREMIUM", label: "فاخر", hint: "إيطالي / أوروبي" },
] as const;
const CAPACITIES = [
  { id: "320", label: "320 كجم (4 أفراد)" },
  { id: "450", label: "450 كجم (6 أفراد)" },
  { id: "630", label: "630 كجم (8 أفراد)" },
  { id: "1000", label: "1000 كجم (13 فرد)" },
] as const;
const BANDS = [
  { id: "upTo5", label: "حتى 5 وقفات" },
  { id: "from6To10", label: "6 – 10 وقفات" },
  { id: "from11", label: "11 وقفة وأكتر" },
] as const;

type TierId = (typeof TIERS)[number]["id"];

/** Form state: every amount as the string in its input ("" = blank). */
interface FormTier {
  capacities: Record<string, { base: string; perExtraStop: string }>;
  automaticDoorPerStop: string;
  gearlessFlat: string;
  maintenance: Record<string, string>;
}
interface FormCard {
  baseStops: string;
  spreadPercent: string;
  installation: { fixed: string; perStop: string };
  tiers: Record<TierId, FormTier>;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** Loose view of the stored JSON — every level may be missing. */
type StoredCard = {
  baseStops?: unknown;
  spreadPercent?: unknown;
  installation?: { fixed?: unknown; perStop?: unknown };
  tiers?: Record<
    string,
    {
      capacities?: Record<string, { base?: unknown; perExtraStop?: unknown }>;
      automaticDoorPerStop?: unknown;
      gearlessFlat?: unknown;
      maintenance?: Record<string, unknown>;
    }
  >;
};

function toForm(raw: unknown): FormCard {
  const src: StoredCard = raw && typeof raw === "object" ? (raw as StoredCard) : {};
  const tiers = Object.fromEntries(
    TIERS.map(({ id }) => {
      const t = src.tiers?.[id] ?? {};
      return [
        id,
        {
          capacities: Object.fromEntries(
            CAPACITIES.map(({ id: c }) => [
              c,
              { base: str(t.capacities?.[c]?.base), perExtraStop: str(t.capacities?.[c]?.perExtraStop) },
            ]),
          ),
          automaticDoorPerStop: str(t.automaticDoorPerStop),
          gearlessFlat: str(t.gearlessFlat),
          maintenance: Object.fromEntries(BANDS.map(({ id: b }) => [b, str(t.maintenance?.[b])])),
        },
      ];
    }),
  ) as Record<TierId, FormTier>;
  return {
    baseStops: str(src.baseStops ?? 4),
    spreadPercent: str(src.spreadPercent ?? 10),
    installation: { fixed: str(src.installation?.fixed), perStop: str(src.installation?.perStop) },
    tiers,
  };
}

const num = (s: string) => (s.trim() === "" ? null : Number(s));

function fromForm(f: FormCard) {
  return {
    baseStops: num(f.baseStops),
    spreadPercent: num(f.spreadPercent),
    installation: { fixed: num(f.installation.fixed), perStop: num(f.installation.perStop) },
    tiers: Object.fromEntries(
      TIERS.map(({ id }) => {
        const t = f.tiers[id];
        return [
          id,
          {
            capacities: Object.fromEntries(
              CAPACITIES.map(({ id: c }) => [
                c,
                { base: num(t.capacities[c].base), perExtraStop: num(t.capacities[c].perExtraStop) },
              ]),
            ),
            automaticDoorPerStop: num(t.automaticDoorPerStop),
            gearlessFlat: num(t.gearlessFlat),
            maintenance: Object.fromEntries(BANDS.map(({ id: b }) => [b, num(t.maintenance[b])])),
          },
        ];
      }),
    ),
  };
}

function MoneyInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <Input
      type="number"
      min="0"
      step="1"
      inputMode="numeric"
      aria-label={label}
      placeholder="—"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-[7rem] tabular-nums"
    />
  );
}

export function CalculatorTab() {
  const [form, setForm] = useState<FormCard>(() => toForm(null));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return apiClient
      .getSystemSettings()
      .then((settings: Record<string, Array<{ key: string; value: string }>>) => {
        const raw = Object.values(settings)
          .flat()
          .find((s) => s.key === CALCULATOR_RATES_KEY)?.value;
        setForm(toForm(raw ? JSON.parse(raw) : null));
      })
      // A blank form here would let "save" wipe the real rate card, so a
      // failed load shows an error with retry instead of empty inputs.
      .catch((error) => setLoadError(error))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setTier = (tier: TierId, patch: (t: FormTier) => FormTier) =>
    setForm((f) => ({ ...f, tiers: { ...f.tiers, [tier]: patch(f.tiers[tier]) } }));

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.updateSystemSettings([{ key: CALCULATOR_RATES_KEY, value: JSON.stringify(fromForm(form)) }]);
      toast.success("تم حفظ أسعار الحاسبة");
    } catch (error) {
      const message = isAxiosError(error) ? error.response?.data?.message : undefined;
      toast.error(Array.isArray(message) ? message.join("، ") : message || "تعذّر حفظ أسعار الحاسبة");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState variant="detail" />;
  }

  if (loadError) {
    return <ErrorState error={loadError} onRetry={() => void load()} />;
  }

  type Capacity = (typeof CAPACITIES)[number];
  const capacityColumns: ResponsiveColumn<Capacity>[] = [
    { key: "capacity", header: "الحمولة", cell: (c) => c.label, mobile: "title" },
    ...TIERS.flatMap((t) =>
      (["base", "perExtraStop"] as const).map((field) => ({
        key: `${t.id}-${field}`,
        header: (
          <span className="flex flex-col">
            <span>
              {t.label} <span className="text-xs font-normal">({t.hint})</span>
            </span>
            <span className="text-xs font-normal">
              {field === "base" ? "السعر الأساسي" : "الوقفة الإضافية"}
            </span>
          </span>
        ),
        cell: (c: Capacity) => (
          <MoneyInput
            label={`${t.label} ${c.label} ${field === "base" ? "السعر الأساسي" : "الوقفة الإضافية"}`}
            value={form.tiers[t.id].capacities[c.id][field]}
            onChange={(v) =>
              setTier(t.id, (tier) => ({
                ...tier,
                capacities: {
                  ...tier.capacities,
                  [c.id]: { ...tier.capacities[c.id], [field]: v },
                },
              }))
            }
          />
        ),
      })),
    ),
  ];

  const EXTRAS = [
    { id: "automaticDoorPerStop", label: "فرق الأبواب الأوتوماتيك (لكل وقفة)", short: "فرق الأبواب الأوتوماتيك" },
    { id: "gearlessFlat", label: "فرق الماكينة الجيرلس (مبلغ ثابت)", short: "فرق الماكينة الجيرلس" },
  ] as const;
  type Extra = (typeof EXTRAS)[number];
  type Band = (typeof BANDS)[number];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            حاسبة سعر الأسانسير
          </CardTitle>
          <CardDescription>
            الأسعار دي بتظهر للعملاء في صفحة «حاسبة سعر الأسانسير» كمدى سعر تقريبي. أي خانة فاضية معناها إن الاختيار
            ده بيطلب عرض سعر بدل ما يظهر رقم. الحاسبة بتشتغل أول ما تملا خانة واحدة على الأقل مع التركيب. كل
            المبالغ بالجنيه المصري.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="baseStops">عدد الوقفات في السعر الأساسي</Label>
            <Input
              id="baseStops"
              type="number"
              min="2"
              max="40"
              value={form.baseStops}
              onChange={(e) => setForm((f) => ({ ...f, baseStops: e.target.value }))}
            />
            <p className="text-xs text-muted-foreground">السعر الأساسي بيغطي لحد العدد ده (بالأرضي).</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="spreadPercent">مدى السعر (%)</Label>
            <Input
              id="spreadPercent"
              type="number"
              min="0"
              max="50"
              value={form.spreadPercent}
              onChange={(e) => setForm((f) => ({ ...f, spreadPercent: e.target.value }))}
            />
            <p className="text-xs text-muted-foreground">العميل بيشوف من الإجمالي لحد الإجمالي + النسبة دي.</p>
          </div>
          <div className="space-y-1.5">
            <Label>التركيب — مبلغ ثابت</Label>
            <MoneyInput
              label="التركيب — مبلغ ثابت"
              value={form.installation.fixed}
              onChange={(v) => setForm((f) => ({ ...f, installation: { ...f.installation, fixed: v } }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>التركيب — لكل وقفة</Label>
            <MoneyInput
              label="التركيب — لكل وقفة"
              value={form.installation.perStop}
              onChange={(v) => setForm((f) => ({ ...f, installation: { ...f.installation, perStop: v } }))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">أسعار المعدات حسب الفئة والحمولة</CardTitle>
          <CardDescription>
            «السعر الأساسي» = المعدات الكاملة (ماكينة جير، كنترول، كابينة، أبواب نصف أوتوماتيك، سكك وحبال) لعدد
            الوقفات الأساسي. «الوقفة الإضافية» = كل وقفة فوق العدد ده.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ResponsiveTable data={[...CAPACITIES]} getRowKey={(c) => c.id} columns={capacityColumns} />
          <ResponsiveTable
            data={[...EXTRAS]}
            getRowKey={(x) => x.id}
            columns={[
              { key: "extra", header: "فروق إضافية", cell: (x: Extra) => x.label, mobile: "title" },
              ...TIERS.map((t) => ({
                key: t.id,
                header: t.label,
                cell: (x: Extra) => (
                  <MoneyInput
                    label={`${t.label} ${x.short}`}
                    value={form.tiers[t.id][x.id]}
                    onChange={(v) => setTier(t.id, (tier) => ({ ...tier, [x.id]: v }))}
                  />
                ),
              })),
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">الصيانة الشهرية</CardTitle>
          <CardDescription>
            سعر عقد الصيانة الشهري حسب عدد الوقفات والفئة — بيظهر في صفحة «تكلفة صيانة الأسانسير الشهرية».
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveTable
            data={[...BANDS]}
            getRowKey={(b) => b.id}
            columns={[
              { key: "band", header: "عدد الوقفات", cell: (b: Band) => b.label, mobile: "title" },
              ...TIERS.map((t) => ({
                key: t.id,
                header: t.label,
                cell: (b: Band) => (
                  <MoneyInput
                    label={`${t.label} صيانة ${b.label}`}
                    value={form.tiers[t.id].maintenance[b.id]}
                    onChange={(v) =>
                      setTier(t.id, (tier) => ({ ...tier, maintenance: { ...tier.maintenance, [b.id]: v } }))
                    }
                  />
                ),
              })),
            ]}
          />
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving}>
        {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
        حفظ أسعار الحاسبة
      </Button>
    </div>
  );
}
