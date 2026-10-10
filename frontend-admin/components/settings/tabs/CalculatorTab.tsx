"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { isAxiosError } from "axios";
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
 * The price is a list of items the owner maintains: each one is either a
 * fixed amount per elevator (machine, cabin, supervision…) or an amount per
 * stop (doors, rails, installation labour…), and is priced flat, by tier, by
 * capacity, or by both. Total = fixed items + per-stop items × stops, so any
 * number of floors is priced. A blank amount means "اطلب عرض سعر" for every
 * choice that includes that item — never a made-up number.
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

const BASES = [
  { id: "FIXED", label: "مبلغ ثابت للأسانسير" },
  { id: "PER_STOP", label: "لكل وقفة" },
] as const;
const CONDITIONS = [
  { id: "ALWAYS", label: "دايمًا" },
  { id: "SEMI_AUTOMATIC_DOORS", label: "لو الأبواب نص أوتوماتيك" },
  { id: "AUTOMATIC_DOORS", label: "لو الأبواب أوتوماتيك" },
  { id: "GEARED", label: "لو الماكينة جير" },
  { id: "GEARLESS", label: "لو الماكينة جيرلس" },
] as const;
const VARIES = [
  { id: "NONE", label: "سعر واحد" },
  { id: "TIER", label: "حسب الفئة" },
  { id: "CAPACITY", label: "حسب الحمولة" },
  { id: "TIER_CAPACITY", label: "حسب الفئة والحمولة" },
] as const;

type TierId = (typeof TIERS)[number]["id"];
type CapacityId = (typeof CAPACITIES)[number]["id"];
type Basis = (typeof BASES)[number]["id"];
type Condition = (typeof CONDITIONS)[number]["id"];
type Varies = (typeof VARIES)[number]["id"];

/** Form state: every amount as the string in its input ("" = blank). */
interface FormItem {
  id: string;
  labelAr: string;
  basis: Basis;
  appliesWhen: Condition;
  varies: Varies;
  amounts: Record<string, string>;
}
interface FormCard {
  spreadPercent: string;
  items: FormItem[];
  maintenance: Record<TierId, Record<string, string>>;
  /** The pre-items rate card, passed back untouched on save. */
  legacyV1?: unknown;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (s: string) => (s.trim() === "" ? null : Number(s));

/** Same keys as the backend's amountKey(). */
function amountKey(varies: Varies, tier: TierId, capacity: CapacityId): string {
  switch (varies) {
    case "NONE":
      return "ALL";
    case "TIER":
      return tier;
    case "CAPACITY":
      return capacity;
    case "TIER_CAPACITY":
      return `${tier}_${capacity}`;
  }
}

/** The items a new card starts from — mirrors defaultPriceItems() in the backend. */
function defaultItems(): FormItem[] {
  const item = (id: string, labelAr: string, basis: Basis, appliesWhen: Condition, varies: Varies): FormItem => ({
    id,
    labelAr,
    basis,
    appliesWhen,
    varies,
    amounts: {},
  });
  return [
    item("machine-geared", "ماكينة جير", "FIXED", "GEARED", "TIER_CAPACITY"),
    item("machine-gearless", "ماكينة جيرلس", "FIXED", "GEARLESS", "TIER_CAPACITY"),
    item("cabin", "الكابينة", "FIXED", "ALWAYS", "TIER_CAPACITY"),
    item("controller", "لوحة الكنترول", "FIXED", "ALWAYS", "TIER"),
    item("safety", "أجهزة الأمان (منظم السرعة والباراشوت)", "FIXED", "ALWAYS", "CAPACITY"),
    item("supervision", "الإشراف الهندسي", "FIXED", "ALWAYS", "NONE"),
    item("doors-semi", "أبواب نص أوتوماتيك", "PER_STOP", "SEMI_AUTOMATIC_DOORS", "TIER"),
    item("doors-auto", "أبواب أوتوماتيك", "PER_STOP", "AUTOMATIC_DOORS", "TIER"),
    item("rails", "السكك والحبال والكابلات", "PER_STOP", "ALWAYS", "CAPACITY"),
    item("labor", "مصنعية التركيب", "PER_STOP", "ALWAYS", "NONE"),
  ];
}

type Stored = {
  spreadPercent?: unknown;
  items?: unknown;
  legacyV1?: unknown;
  tiers?: Record<string, { maintenance?: Record<string, unknown> }>;
};

function toForm(raw: unknown): FormCard {
  const src: Stored = raw && typeof raw === "object" ? (raw as Stored) : {};
  const maintenance = Object.fromEntries(
    TIERS.map(({ id }) => [id, Object.fromEntries(BANDS.map(({ id: b }) => [b, str(src.tiers?.[id]?.maintenance?.[b])]))]),
  ) as FormCard["maintenance"];
  const stored = Array.isArray(src.items) ? (src.items as Array<Record<string, unknown>>) : null;
  const items: FormItem[] = stored
    ? stored.map((i) => ({
        id: str(i.id),
        labelAr: str(i.labelAr),
        basis: (i.basis as Basis) ?? "FIXED",
        appliesWhen: (i.appliesWhen as Condition) ?? "ALWAYS",
        varies: (i.varies as Varies) ?? "NONE",
        amounts: Object.fromEntries(
          Object.entries((i.amounts as Record<string, unknown>) ?? {}).map(([k, v]) => [k, str(v)]),
        ),
      }))
    : defaultItems();
  return {
    spreadPercent: str(src.spreadPercent ?? 10),
    items,
    maintenance,
    // A version-1 card is the legacy itself; a version-2 card carries it along.
    legacyV1: stored ? src.legacyV1 : raw && typeof raw === "object" ? raw : undefined,
  };
}

function fromForm(f: FormCard) {
  return {
    version: 2,
    spreadPercent: num(f.spreadPercent),
    items: f.items.map((i) => ({
      id: i.id,
      labelAr: i.labelAr,
      basis: i.basis,
      appliesWhen: i.appliesWhen,
      varies: i.varies,
      amounts: Object.fromEntries(Object.entries(i.amounts).map(([k, v]) => [k, num(v)])),
    })),
    tiers: Object.fromEntries(
      TIERS.map(({ id }) => [
        id,
        { maintenance: Object.fromEntries(BANDS.map(({ id: b }) => [b, num(f.maintenance[id][b])])) },
      ]),
    ),
    ...(f.legacyV1 ? { legacyV1: f.legacyV1 } : {}),
  };
}

const newItemId = () => `item-${Date.now().toString(36)}`;

function MoneyInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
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
      className="min-w-[6.5rem] tabular-nums"
    />
  );
}

function Select<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** The amount inputs for one item, shaped by what it varies on. */
function ItemAmounts({ item, onChange }: { item: FormItem; onChange: (key: string, v: string) => void }) {
  const input = (key: string, label: string) => (
    <MoneyInput label={`${item.labelAr} ${label}`} value={item.amounts[key] ?? ""} onChange={(v) => onChange(key, v)} />
  );
  if (item.varies === "NONE") {
    return <div className="max-w-[12rem]">{input("ALL", "السعر")}</div>;
  }
  if (item.varies === "TIER") {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {TIERS.map((t) => (
          <div key={t.id} className="space-y-1">
            <Label className="text-xs">{t.label}</Label>
            {input(t.id, t.label)}
          </div>
        ))}
      </div>
    );
  }
  if (item.varies === "CAPACITY") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CAPACITIES.map((c) => (
          <div key={c.id} className="space-y-1">
            <Label className="text-xs">{c.label}</Label>
            {input(c.id, c.label)}
          </div>
        ))}
      </div>
    );
  }
  return (
    <ResponsiveTable
      data={[...CAPACITIES]}
      getRowKey={(c) => c.id}
      columns={[
        { key: "capacity", header: "الحمولة", cell: (c) => c.label, mobile: "title" },
        ...TIERS.map((t) => ({
          key: t.id,
          header: t.label,
          cell: (c: (typeof CAPACITIES)[number]) => input(`${t.id}_${c.id}`, `${t.label} ${c.label}`),
        })),
      ]}
    />
  );
}

export function CalculatorTab() {
  const [form, setForm] = useState<FormCard>(() => toForm(null));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [preview, setPreview] = useState<{ tier: TierId; capacity: CapacityId; floors: string; automatic: boolean; gearless: boolean }>({
    tier: "STANDARD",
    capacity: "630",
    floors: "5",
    automatic: false,
    gearless: false,
  });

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

  const setItem = (index: number, patch: (i: FormItem) => FormItem) =>
    setForm((f) => ({ ...f, items: f.items.map((it, n) => (n === index ? patch(it) : it)) }));
  const moveItem = (index: number, by: -1 | 1) =>
    setForm((f) => {
      const items = [...f.items];
      const to = index + by;
      if (to < 0 || to >= items.length) return f;
      [items[index], items[to]] = [items[to], items[index]];
      return { ...f, items };
    });
  const removeItem = (index: number) => setForm((f) => ({ ...f, items: f.items.filter((_, n) => n !== index) }));
  const addItem = () =>
    setForm((f) => ({
      ...f,
      items: [
        ...f.items,
        { id: newItemId(), labelAr: "", basis: "FIXED", appliesWhen: "ALWAYS", varies: "NONE", amounts: {} },
      ],
    }));

  /** Worked example with the current (unsaved) numbers. */
  const example = useMemo(() => {
    const floors = Math.max(1, Math.min(40, Math.round(Number(preview.floors) || 0)));
    const stops = floors + 1;
    const door: Condition = preview.automatic ? "AUTOMATIC_DOORS" : "SEMI_AUTOMATIC_DOORS";
    const machine: Condition = preview.gearless ? "GEARLESS" : "GEARED";
    const lines: { label: string; amount: number | null }[] = [];
    for (const item of form.items) {
      if (item.appliesWhen !== "ALWAYS" && item.appliesWhen !== door && item.appliesWhen !== machine) continue;
      const unit = num(item.amounts[amountKey(item.varies, preview.tier, preview.capacity)] ?? "");
      const perStop = item.basis === "PER_STOP";
      lines.push({
        label: perStop ? `${item.labelAr || "بند بدون اسم"} × ${stops} وقفات` : item.labelAr || "بند بدون اسم",
        amount: unit === null || !Number.isFinite(unit) ? null : perStop ? unit * stops : unit,
      });
    }
    const missing = lines.filter((l) => l.amount === null).length;
    const total = lines.reduce((n, l) => n + (l.amount ?? 0), 0);
    return { stops, lines, missing, total };
  }, [form.items, preview]);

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

  type Band = (typeof BANDS)[number];
  const egp = (n: number) => `${Math.round(n).toLocaleString("ar-EG")} ج.م`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            حاسبة سعر الأسانسير
          </CardTitle>
          <CardDescription>
            السعر = البنود الثابتة + (بنود الوقفة × عدد الوقفات)، فبيشتغل على أي عدد أدوار. ضيف أو شيل أو رتّب البنود
            زي ما تحب. أي بند داخل في اختيار العميل ومن غير سعر بيخلي الاختيار ده يطلب عرض سعر بدل ما يظهر رقم. كل
            المبالغ بالجنيه المصري.
          </CardDescription>
        </CardHeader>
        <CardContent className="max-w-xs space-y-1.5">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">بنود السعر</CardTitle>
          <CardDescription>
            «مبلغ ثابت» بيتحسب مرة واحدة للأسانسير (الماكينة، الكابينة، الإشراف…). «لكل وقفة» بيتضرب في عدد الوقفات
            (الأبواب، السكك والحبال، مصنعية التركيب…).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {form.items.map((item, index) => (
            <div key={item.id} className="space-y-4 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[14rem] flex-1 space-y-1">
                  <Label htmlFor={`label-${item.id}`}>اسم البند</Label>
                  <Input
                    id={`label-${item.id}`}
                    value={item.labelAr}
                    placeholder="مثلاً: الكابينة"
                    onChange={(e) => setItem(index, (i) => ({ ...i, labelAr: e.target.value }))}
                  />
                </div>
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="icon" aria-label="لفوق" disabled={index === 0} onClick={() => moveItem(index, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="لتحت"
                    disabled={index === form.items.length - 1}
                    onClick={() => moveItem(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="outline" size="icon" aria-label="حذف البند" onClick={() => removeItem(index)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">طريقة الحساب</Label>
                  <Select label="طريقة الحساب" value={item.basis} options={BASES} onChange={(v) => setItem(index, (i) => ({ ...i, basis: v }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">بيتحسب إمتى</Label>
                  <Select
                    label="بيتحسب إمتى"
                    value={item.appliesWhen}
                    options={CONDITIONS}
                    onChange={(v) => setItem(index, (i) => ({ ...i, appliesWhen: v }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">السعر بيختلف حسب</Label>
                  <Select label="السعر بيختلف حسب" value={item.varies} options={VARIES} onChange={(v) => setItem(index, (i) => ({ ...i, varies: v }))} />
                </div>
              </div>
              <ItemAmounts
                item={item}
                onChange={(key, v) => setItem(index, (i) => ({ ...i, amounts: { ...i.amounts, [key]: v } }))}
              />
            </div>
          ))}
          <Button type="button" variant="outline" onClick={addItem}>
            <Plus className="me-2 h-4 w-4" />
            إضافة بند
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">مثال بالأسعار الحالية</CardTitle>
          <CardDescription>جرّب أي مبنى وشوف الحساب قبل ما تحفظ. ده للمراجعة بس ومش بيتحفظ.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-xs">الفئة</Label>
              <Select label="الفئة" value={preview.tier} options={TIERS} onChange={(v) => setPreview((p) => ({ ...p, tier: v }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">الحمولة</Label>
              <Select label="الحمولة" value={preview.capacity} options={CAPACITIES} onChange={(v) => setPreview((p) => ({ ...p, capacity: v }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">عدد الأدوار فوق الأرضي</Label>
              <Input
                type="number"
                min="1"
                max="40"
                value={preview.floors}
                onChange={(e) => setPreview((p) => ({ ...p, floors: e.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={preview.automatic} onChange={(e) => setPreview((p) => ({ ...p, automatic: e.target.checked }))} />
              أبواب أوتوماتيك
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={preview.gearless} onChange={(e) => setPreview((p) => ({ ...p, gearless: e.target.checked }))} />
              ماكينة جيرلس
            </label>
          </div>
          <ul className="divide-y divide-border rounded-md border border-border text-sm">
            {example.lines.map((l, n) => (
              <li key={n} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>{l.label}</span>
                <span className={l.amount === null ? "text-destructive" : "tabular-nums"}>
                  {l.amount === null ? "مفيش سعر" : egp(l.amount)}
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 bg-muted/50 px-3 py-2 font-semibold">
              <span>الإجمالي ({example.stops} وقفات)</span>
              <span className="tabular-nums">
                {example.missing > 0 ? `ناقص ${example.missing} سعر — العميل هيشوف «اطلب عرض سعر»` : egp(example.total)}
              </span>
            </li>
          </ul>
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
                    value={form.maintenance[t.id][b.id]}
                    onChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        maintenance: { ...f.maintenance, [t.id]: { ...f.maintenance[t.id], [b.id]: v } },
                      }))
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
