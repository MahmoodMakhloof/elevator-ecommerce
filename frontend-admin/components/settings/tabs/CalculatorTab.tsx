"use client";

import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { ArrowDown, ArrowUp, Calculator, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState, ResponsiveTable } from "@/components/admin";

/**
 * Rate card for the storefront's elevator price calculator
 * (montralift.com/elevator-price-calculator), stored as the
 * `elevator_calculator_rates` system setting and validated by the backend
 * (backend/src/calculator/elevator-rates.ts).
 *
 * Built to be filled and tuned fast: each item has ONE price (per elevator
 * or per stop), and two small factor tables scale the items marked "by
 * tier" / "by capacity":
 *
 *   item = price × tier factor? × capacity factor?
 *   total = fixed items + per-stop items × stops
 *
 * The preview beside the list recomputes on every keystroke, before saving.
 * A blank price or factor means "اطلب عرض سعر" for every choice that needs
 * it — never a made-up number.
 */
export const CALCULATOR_RATES_KEY = "elevator_calculator_rates";

const TIERS = [
  { id: "ECONOMY", label: "اقتصادي", hint: "صيني / محلي" },
  { id: "STANDARD", label: "متوسط", hint: "تركي" },
  { id: "PREMIUM", label: "فاخر", hint: "إيطالي / أوروبي" },
] as const;
const CAPACITIES = [
  { id: "320", label: "320 كجم" },
  { id: "450", label: "450 كجم" },
  { id: "630", label: "630 كجم" },
  { id: "1000", label: "1000 كجم" },
] as const;
const BANDS = [
  { id: "upTo5", label: "حتى 5 وقفات" },
  { id: "from6To10", label: "6 – 10 وقفات" },
  { id: "from11", label: "11 وقفة وأكتر" },
] as const;
const BASES = [
  { id: "FIXED", label: "ثابت للأسانسير" },
  { id: "PER_STOP", label: "لكل وقفة" },
] as const;
const CONDITIONS = [
  { id: "ALWAYS", label: "دايمًا" },
  { id: "SEMI_AUTOMATIC_DOORS", label: "مع أبواب نص أوتوماتيك" },
  { id: "AUTOMATIC_DOORS", label: "مع أبواب أوتوماتيك" },
  { id: "GEARED", label: "مع ماكينة جير" },
  { id: "GEARLESS", label: "مع ماكينة جيرلس" },
] as const;
/** Building sizes the quick table compares (floors above ground). */
const TABLE_FLOORS = [3, 5, 7, 10] as const;

type TierId = (typeof TIERS)[number]["id"];
type CapacityId = (typeof CAPACITIES)[number]["id"];
type Basis = (typeof BASES)[number]["id"];
type Condition = (typeof CONDITIONS)[number]["id"];

/** Form state: numbers as the strings in their inputs ("" = blank). */
interface FormItem {
  id: string;
  labelAr: string;
  basis: Basis;
  appliesWhen: Condition;
  price: string;
  byTier: boolean;
  byCapacity: boolean;
}
interface FormCard {
  spreadPercent: string;
  tierFactors: Record<TierId, string>;
  capacityFactors: Record<CapacityId, string>;
  items: FormItem[];
  maintenance: Record<TierId, Record<string, string>>;
  /** The pre-items rate card, passed back untouched on save. */
  legacyV1?: unknown;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (s: string) => (s.trim() === "" ? null : Number(s));

/** The items a new card starts from — mirrors defaultPriceItems() in the backend. */
function defaultItems(): FormItem[] {
  const item = (id: string, labelAr: string, basis: Basis, appliesWhen: Condition, byTier: boolean, byCapacity: boolean): FormItem => ({
    id,
    labelAr,
    basis,
    appliesWhen,
    price: "",
    byTier,
    byCapacity,
  });
  return [
    item("machine-geared", "ماكينة جير", "FIXED", "GEARED", true, true),
    item("machine-gearless", "ماكينة جيرلس", "FIXED", "GEARLESS", true, true),
    item("cabin", "الكابينة", "FIXED", "ALWAYS", true, true),
    item("controller", "لوحة الكنترول", "FIXED", "ALWAYS", true, false),
    item("safety", "أجهزة الأمان (منظم السرعة والباراشوت)", "FIXED", "ALWAYS", false, true),
    item("supervision", "الإشراف الهندسي", "FIXED", "ALWAYS", false, false),
    item("doors-semi", "أبواب نص أوتوماتيك", "PER_STOP", "SEMI_AUTOMATIC_DOORS", true, false),
    item("doors-auto", "أبواب أوتوماتيك", "PER_STOP", "AUTOMATIC_DOORS", true, false),
    item("rails", "السكك والحبال والكابلات", "PER_STOP", "ALWAYS", false, true),
    item("labor", "مصنعية التركيب", "PER_STOP", "ALWAYS", false, false),
  ];
}

type Stored = {
  spreadPercent?: unknown;
  tierFactors?: Record<string, unknown>;
  capacityFactors?: Record<string, unknown>;
  items?: unknown;
  legacyV1?: unknown;
  tiers?: Record<string, { maintenance?: Record<string, unknown> }>;
};

function toForm(raw: unknown): FormCard {
  const src: Stored = raw && typeof raw === "object" ? (raw as Stored) : {};
  const stored = Array.isArray(src.items) ? (src.items as Array<Record<string, unknown>>) : null;
  return {
    spreadPercent: str(src.spreadPercent ?? 10),
    tierFactors: Object.fromEntries(TIERS.map(({ id }) => [id, str(src.tierFactors?.[id])])) as FormCard["tierFactors"],
    capacityFactors: Object.fromEntries(
      CAPACITIES.map(({ id }) => [id, str(src.capacityFactors?.[id])]),
    ) as FormCard["capacityFactors"],
    items: stored
      ? stored.map((i) => ({
          id: str(i.id),
          labelAr: str(i.labelAr),
          basis: (i.basis as Basis) ?? "FIXED",
          appliesWhen: (i.appliesWhen as Condition) ?? "ALWAYS",
          price: str(i.price),
          byTier: i.byTier === true,
          byCapacity: i.byCapacity === true,
        }))
      : defaultItems(),
    maintenance: Object.fromEntries(
      TIERS.map(({ id }) => [id, Object.fromEntries(BANDS.map(({ id: b }) => [b, str(src.tiers?.[id]?.maintenance?.[b])]))]),
    ) as FormCard["maintenance"],
    // A version-1 card is the legacy itself; a version-2 card carries it along.
    legacyV1: stored ? src.legacyV1 : raw && typeof raw === "object" ? raw : undefined,
  };
}

function fromForm(f: FormCard) {
  return {
    version: 2,
    spreadPercent: num(f.spreadPercent),
    tierFactors: Object.fromEntries(TIERS.map(({ id }) => [id, num(f.tierFactors[id])])),
    capacityFactors: Object.fromEntries(CAPACITIES.map(({ id }) => [id, num(f.capacityFactors[id])])),
    items: f.items.map((i) => ({
      id: i.id,
      labelAr: i.labelAr,
      basis: i.basis,
      appliesWhen: i.appliesWhen,
      price: num(i.price),
      byTier: i.byTier,
      byCapacity: i.byCapacity,
    })),
    tiers: Object.fromEntries(
      TIERS.map(({ id }) => [id, { maintenance: Object.fromEntries(BANDS.map(({ id: b }) => [b, num(f.maintenance[id][b])])) }]),
    ),
    ...(f.legacyV1 ? { legacyV1: f.legacyV1 } : {}),
  };
}

interface Example {
  tier: TierId;
  capacity: CapacityId;
  floors: number;
  automatic: boolean;
  gearless: boolean;
}

/** Same arithmetic as the storefront (frontend-client/lib/calculator/estimate.ts). */
function estimate(f: FormCard, ex: Example) {
  const stops = ex.floors + 1;
  const door: Condition = ex.automatic ? "AUTOMATIC_DOORS" : "SEMI_AUTOMATIC_DOORS";
  const machine: Condition = ex.gearless ? "GEARLESS" : "GEARED";
  const lines: { label: string; amount: number | null; why?: string }[] = [];
  for (const item of f.items) {
    if (item.appliesWhen !== "ALWAYS" && item.appliesWhen !== door && item.appliesWhen !== machine) continue;
    const label = item.labelAr || "بند بدون اسم";
    const price = num(item.price);
    const tf = item.byTier ? num(f.tierFactors[ex.tier]) : 1;
    const cf = item.byCapacity ? num(f.capacityFactors[ex.capacity]) : 1;
    const why = price === null ? "لا يوجد سعر" : tf === null ? "معامل الفئة فارغ" : cf === null ? "معامل الحمولة فارغ" : undefined;
    const unit = why ? null : price! * tf! * cf!;
    const perStop = item.basis === "PER_STOP";
    lines.push({
      label: perStop ? `${label} × ${stops} وقفات` : label,
      amount: unit === null || !Number.isFinite(unit) ? null : perStop ? unit * stops : unit,
      why,
    });
  }
  const missing = lines.filter((l) => l.amount === null).length;
  const total = lines.reduce((n, l) => n + (l.amount ?? 0), 0);
  return { stops, lines, total: missing > 0 || lines.length === 0 ? null : total };
}

const egp = (n: number) => `${Math.round(n).toLocaleString("ar-EG-u-nu-latn")} ج.م`;
const newItemId = () => `item-${Date.now().toString(36)}`;

function NumberInput({
  value,
  onChange,
  label,
  placeholder = "—",
  step = "1",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  step?: string;
  className?: string;
}) {
  return (
    <Input
      type="number"
      min="0"
      step={step}
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`tabular-nums ${className}`}
    />
  );
}

function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  className = "",
}: {
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`h-10 rounded-md border border-input bg-background px-2 text-sm ${className}`}
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={`h-10 rounded-md border px-3 text-sm font-medium transition-colors ${
        checked ? "border-primary bg-primary/10 text-primary" : "border-input text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export function CalculatorTab() {
  const [form, setForm] = useState<FormCard>(() => toForm(null));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [example, setExample] = useState<Example>({
    tier: "STANDARD",
    capacity: "630",
    floors: 5,
    automatic: false,
    gearless: false,
  });
  const previewRef = useRef<HTMLDivElement>(null);
  // Version of the rate card this form was loaded from (lost-update protection).
  const versionRef = useRef<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return apiClient
      .getRegistryValues([CALCULATOR_RATES_KEY])
      .then(({ values, versions }) => {
        const raw = values[CALCULATOR_RATES_KEY];
        versionRef.current = versions[CALCULATOR_RATES_KEY] ?? null;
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

  const setItem = (index: number, patch: Partial<FormItem>) =>
    setForm((f) => ({ ...f, items: f.items.map((it, n) => (n === index ? { ...it, ...patch } : it)) }));
  const moveItem = (index: number, by: -1 | 1) =>
    setForm((f) => {
      const to = index + by;
      if (to < 0 || to >= f.items.length) return f;
      const items = [...f.items];
      [items[index], items[to]] = [items[to], items[index]];
      return { ...f, items };
    });
  const removeItem = (index: number) => setForm((f) => ({ ...f, items: f.items.filter((_, n) => n !== index) }));
  const addItem = () =>
    setForm((f) => ({
      ...f,
      items: [...f.items, { id: newItemId(), labelAr: "", basis: "FIXED", appliesWhen: "ALWAYS", price: "", byTier: false, byCapacity: false }],
    }));

  const current = useMemo(() => estimate(form, example), [form, example]);
  const table = useMemo(
    () =>
      TABLE_FLOORS.map((floors) => ({
        floors,
        totals: TIERS.map((t) => estimate(form, { ...example, tier: t.id, floors }).total),
      })),
    [form, example],
  );

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.updateSystemSettings([
        {
          key: CALCULATOR_RATES_KEY,
          value: JSON.stringify(fromForm(form)),
          expectedUpdatedAt: versionRef.current,
        },
      ]);
      versionRef.current =
        (await apiClient.getRegistryValues([CALCULATOR_RATES_KEY])).versions[CALCULATOR_RATES_KEY] ?? null;
      toast.success("تم حفظ أسعار الحاسبة");
    } catch (error) {
      toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ أسعار الحاسبة"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState variant="detail" />;
  if (loadError) return <ErrorState error={loadError} onRetry={() => void load()} />;

  type Band = (typeof BANDS)[number];
  const spread = Math.max(0, num(form.spreadPercent) ?? 10);
  const tierLabel = TIERS.find((t) => t.id === example.tier)!.label;

  return (
    <div className="space-y-6 pb-24 lg:pb-0">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            حاسبة سعر الأسانسير
          </CardTitle>
          <CardDescription>
            لكل بند سعر واحد. البنود التي عليها «بالفئة» أو «بالحمولة» تُضرب في معاملها. الإجمالي = البنود
            الثابتة + بنود الوقفة × عدد الوقفات. تتحدث المعاينة مع كل رقم تكتبه، ولا يُحفظ شيء إلا عند الضغط على «حفظ».
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_1.4fr_auto]">
          <div className="space-y-2">
            <p className="text-sm font-semibold">معامل الفئة</p>
            <div className="grid grid-cols-3 gap-2">
              {TIERS.map((t) => (
                <div key={t.id} className="space-y-1">
                  <Label className="text-xs">{t.label}</Label>
                  <NumberInput
                    label={`معامل ${t.label}`}
                    step="0.05"
                    value={form.tierFactors[t.id]}
                    onChange={(v) => setForm((f) => ({ ...f, tierFactors: { ...f.tierFactors, [t.id]: v } }))}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">معامل الحمولة</p>
            <div className="grid grid-cols-4 gap-2">
              {CAPACITIES.map((c) => (
                <div key={c.id} className="space-y-1">
                  <Label className="text-xs">{c.label}</Label>
                  <NumberInput
                    label={`معامل ${c.label}`}
                    step="0.05"
                    value={form.capacityFactors[c.id]}
                    onChange={(v) => setForm((f) => ({ ...f, capacityFactors: { ...f.capacityFactors, [c.id]: v } }))}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">مدى السعر</p>
            <div className="space-y-1">
              <Label className="text-xs">نسبة %</Label>
              <NumberInput
                label="مدى السعر"
                value={form.spreadPercent}
                onChange={(v) => setForm((f) => ({ ...f, spreadPercent: v }))}
                className="w-24"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground md:col-span-3">
            مثال: اقتصادي 1، متوسط 1.3، فاخر 1.8 — و320 كجم 0.85، 450 كجم 1، 630 كجم 1.15، 1000 كجم 1.5. المعامل
            الفارغ يعني أن هذه الفئة أو الحمولة غير معروضة للعميل.
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">البنود</CardTitle>
            <CardDescription>«ثابت» يُحسب مرة واحدة للمصعد، و«لكل وقفة» يُضرب في عدد الوقفات.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {form.items.map((item, index) => (
              <div key={item.id} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    aria-label="اسم البند"
                    value={item.labelAr}
                    placeholder="اسم البند"
                    onChange={(e) => setItem(index, { labelAr: e.target.value })}
                    className="min-w-[10rem] flex-1 font-medium"
                  />
                  <NumberInput
                    label={`سعر ${item.labelAr}`}
                    placeholder="السعر"
                    value={item.price}
                    onChange={(v) => setItem(index, { price: v })}
                    className="w-32"
                  />
                  <Select label="طريقة الحساب" value={item.basis} options={BASES} onChange={(v) => setItem(index, { basis: v })} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Toggle checked={item.byTier} onChange={(v) => setItem(index, { byTier: v })}>
                    × الفئة
                  </Toggle>
                  <Toggle checked={item.byCapacity} onChange={(v) => setItem(index, { byCapacity: v })}>
                    × الحمولة
                  </Toggle>
                  <Select
                    label="يُحسب متى"
                    value={item.appliesWhen}
                    options={CONDITIONS}
                    onChange={(v) => setItem(index, { appliesWhen: v })}
                    className="min-w-[10rem] flex-1"
                  />
                  <div className="flex gap-1">
                    <Button type="button" variant="ghost" size="icon" aria-label="لفوق" disabled={index === 0} onClick={() => moveItem(index, -1)}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="لتحت"
                      disabled={index === form.items.length - 1}
                      onClick={() => moveItem(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="حذف البند" onClick={() => removeItem(index)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={addItem}>
              <Plus className="me-2 h-4 w-4" />
              إضافة بند
            </Button>
          </CardContent>
        </Card>

        <div ref={previewRef} className="lg:sticky lg:top-4 lg:self-start">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">جرّب</CardTitle>
              <CardDescription>يُحسب بالأرقام الظاهرة على الشاشة، حتى قبل الحفظ.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <Select label="الفئة" value={example.tier} options={TIERS} onChange={(v) => setExample((e) => ({ ...e, tier: v }))} />
                <Select
                  label="الحمولة"
                  value={example.capacity}
                  options={CAPACITIES}
                  onChange={(v) => setExample((e) => ({ ...e, capacity: v }))}
                />
                <div className="col-span-2 flex items-center gap-2">
                  <Label htmlFor="ex-floors" className="shrink-0 text-sm">
                    عدد الأدوار
                  </Label>
                  <Input
                    id="ex-floors"
                    type="number"
                    min="1"
                    max="40"
                    value={example.floors}
                    onChange={(e) =>
                      setExample((x) => ({ ...x, floors: Math.max(1, Math.min(40, Math.round(Number(e.target.value) || 1))) }))
                    }
                    className="w-20"
                  />
                  <span className="text-xs text-muted-foreground">= {current.stops} وقفات</span>
                </div>
                <Toggle checked={example.automatic} onChange={(v) => setExample((e) => ({ ...e, automatic: v }))}>
                  أبواب أوتوماتيك
                </Toggle>
                <Toggle checked={example.gearless} onChange={(v) => setExample((e) => ({ ...e, gearless: v }))}>
                  جيرلس
                </Toggle>
              </div>

              <ul className="divide-y divide-border rounded-md border border-border text-sm">
                {current.lines.map((l, n) => (
                  <li key={n} className="flex items-center justify-between gap-3 px-3 py-1.5">
                    <span className="min-w-0 truncate">{l.label}</span>
                    <span className={l.amount === null ? "shrink-0 text-xs text-destructive" : "shrink-0 tabular-nums"}>
                      {l.amount === null ? l.why : egp(l.amount)}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between gap-3 bg-muted/60 px-3 py-2 font-semibold">
                  <span>ما يراه العميل</span>
                  <span className="tabular-nums">
                    {current.total === null
                      ? "اطلب عرض سعر"
                      : `${egp(current.total)} – ${egp(current.total * (1 + spread / 100))}`}
                  </span>
                </li>
              </ul>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                  الإجمالي حسب الأدوار والفئة ({CAPACITIES.find((c) => c.id === example.capacity)!.label})
                </p>
                <table className="w-full text-xs tabular-nums">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="py-1 text-start font-medium">أدوار</th>
                      {TIERS.map((t) => (
                        <th key={t.id} className="py-1 text-end font-medium">
                          {t.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.map((row) => (
                      <tr key={row.floors} className="border-t border-border">
                        <td className="py-1.5">{row.floors}</td>
                        {row.totals.map((v, i) => (
                          <td key={i} className="py-1.5 text-end">
                            {v === null ? "—" : Math.round(v / 1000).toLocaleString("ar-EG-u-nu-latn") + " ألف"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">الصيانة الشهرية</CardTitle>
          <CardDescription>
            سعر عقد الصيانة الشهري حسب عدد الوقفات والفئة — يظهر في صفحة «تكلفة صيانة الأسانسير الشهرية».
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
                  <NumberInput
                    label={`${t.label} صيانة ${b.label}`}
                    value={form.maintenance[t.id][b.id]}
                    onChange={(v) =>
                      setForm((f) => ({ ...f, maintenance: { ...f.maintenance, [t.id]: { ...f.maintenance[t.id], [b.id]: v } } }))
                    }
                    className="min-w-[6.5rem]"
                  />
                ),
              })),
            ]}
          />
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="hidden lg:inline-flex">
        {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
        حفظ أسعار الحاسبة
      </Button>

      {/* Phones: the running total and save stay in reach while editing items. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="min-w-0 flex-1 text-start"
          >
            <span className="block truncate text-xs text-muted-foreground">
              {example.floors} أدوار · {tierLabel} · {example.capacity} كجم
            </span>
            <span className="block truncate text-sm font-semibold tabular-nums">
              {current.total === null ? "اطلب عرض سعر" : egp(current.total)}
            </span>
          </button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
            حفظ
          </Button>
        </div>
      </div>
    </div>
  );
}
