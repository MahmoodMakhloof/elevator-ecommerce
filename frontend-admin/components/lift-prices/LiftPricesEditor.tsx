"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { AlertTriangle, Check, Eye, Loader2, Minus, Plus, RotateCcw, Save, Scale, SlidersHorizontal, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { Button } from "@/components/ui/button";
import { Section, SegmentedControl } from "@/components/admin";
import {
  BAND_AR,
  DOORS_AR,
  LIFT_CAPACITIES,
  LIFT_MAINTENANCE_BANDS,
  LIFT_PRICES_KEY,
  LIFT_TIERS,
  MACHINE_AR,
  REVIEWED_WITHIN_DAYS,
  SUGGESTED,
  SUGGESTED_AT,
  TIER_AR,
  daysAgoAr,
  daysSince,
  egp,
  floorsAr,
  persons,
  warningAr,
} from "@/lib/calculator/editor";
import {
  MAX_LIFT_FLOORS,
  REFERENCE_FLOORS,
  automaticDoorsExtra,
  changeAll,
  fitPrices,
  liftEstimate,
  liftPrice,
  liftWarnings,
  packageChoice,
  stopsOf,
  type LiftAmount,
  type LiftCapacity,
  type LiftChoice,
  type LiftDoors,
  type LiftMachine,
  type LiftPackage,
  type LiftPriceList,
  type LiftTier,
} from "@/lib/calculator/price";
import { cn } from "@/lib/utils";
import { PriceField } from "./PriceField";

/** The heights the customer's table shows (frontend-client/lib/calculator/price-table.ts). */
const TABLE_FLOORS = [2, 3, 4, 5, 6, 7, 8, 10, 12];

const cell = "px-1 py-1 align-top sm:px-2";
const rowHead = "py-1 pe-1 text-start align-top text-sm font-semibold sm:pe-3";
const caption = "block text-xs font-normal text-muted-foreground";

/** Two or more choices in one line; the chosen one is filled. */
function Pick<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md border border-border bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "min-h-9 flex-1 whitespace-nowrap rounded-sm px-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
            value === o.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const DOOR_OPTIONS = (["SEMI_AUTOMATIC", "AUTOMATIC"] as const).map((id) => ({ id, label: DOORS_AR[id] }));
const MACHINE_OPTIONS = (["GEARED", "GEARLESS"] as const).map((id) => ({ id, label: MACHINE_AR[id] }));
const TIER_OPTIONS = LIFT_TIERS.map((id) => ({ id, label: TIER_AR[id].title }));
const CAPACITY_OPTIONS = LIFT_CAPACITIES.map((id) => ({ id, label: persons(id).split(" ")[0] }));

function Stepper({ value, min, max, onChange, label, suffix = "" }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; suffix?: string }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <Button type="button" variant="outline" size="icon" aria-label="أقل" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" />
      </Button>
      <span className="min-w-12 text-center text-base font-semibold tabular-nums" dir="ltr">
        {value}
        {suffix}
      </span>
      <Button type="button" variant="outline" size="icon" aria-label="أكثر" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" />
      </Button>
    </div>
  );
}

const Columns = ({ head }: { head: string }) => (
  <colgroup>
    <col className={head} />
    <col />
    <col />
    <col />
  </colgroup>
);

/** The list on the owner's screen: written, checked and previewed here, and shown to customers once it is saved. */
export function LiftPricesEditor({ initial, savedAt }: { initial: LiftPriceList; savedAt: string | null }) {
  const [list, setList] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  // When the stored list was last saved: the version this one replaces, and the date it was reviewed.
  const [reviewedAt, setReviewedAt] = useState(savedAt);
  const [saving, setSaving] = useState(false);
  const empty = LIFT_TIERS.every((t) => LIFT_CAPACITIES.every((c) => list.packages[t].prices[c] === null));
  // The proposed amounts under the owner's own; open from the start where there is nothing to compare them with.
  const [comparing, setComparing] = useState(empty);

  const dirty = JSON.stringify(list) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const warnings = useMemo(() => liftWarnings(list), [list]);
  const setPackage = (tier: LiftTier, patch: Partial<LiftPackage>) => setList({ ...list, packages: { ...list.packages, [tier]: { ...list.packages[tier], ...patch } } });
  const odd = (tier: LiftTier, c: LiftCapacity) => warnings.some((w) => (w.kind === "BIGGER_IS_CHEAPER" || w.kind === "BETTER_IS_CHEAPER") && w.tier === tier && w.capacity === c);
  const hint = (v: LiftAmount) => (comparing ? v : null);

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.updateSystemSettings([{ key: LIFT_PRICES_KEY, value: JSON.stringify({ version: 3, ...list }), expectedUpdatedAt: reviewedAt }]);
      const { versions } = await apiClient.getRegistryValues([LIFT_PRICES_KEY]);
      setSaved(JSON.stringify(list));
      setReviewedAt(versions[LIFT_PRICES_KEY] ?? null);
      toast.success("تم الحفظ. تظهر الأسعار على الموقع والتطبيق خلال 5 دقائق.");
    } catch (e) {
      toast.error(settingsSaveErrorMessage(e, "تعذّر حفظ الأسعار"));
    } finally {
      setSaving(false);
    }
  };

  const doorsExtra = automaticDoorsExtra(list, REFERENCE_FLOORS);
  const age = daysSince(reviewedAt);
  const stale = age !== null && age >= REVIEWED_WITHIN_DAYS;

  return (
    <div>
      {warnings.length ? (
        <div role="status" className="mb-6 rounded-lg border border-warning/40 bg-warning/10 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle className="size-4 text-warning" />
            راجع هذه النقاط قبل الحفظ
          </p>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
            {warnings.map((w) => (
              <li key={JSON.stringify(w)}>{warningAr(w)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* On a phone what the customer sees comes right after the prices; on a desktop it stays beside everything. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Section
          className="min-w-0 xl:col-start-1"
          title={`سعر المصعد كاملًا: عمارة ${floorsAr(REFERENCE_FLOORS)}`}
          description={`بالجنيه، شامل التوريد والتركيب، لمبنى أرضي و${floorsAr(REFERENCE_FLOORS)} (${stopsOf(REFERENCE_FLOORS)} وقفات). اترك الخانة فارغة لما لا تعرضه.`}
          actions={
            <Button type="button" variant="outline" size="sm" aria-pressed={comparing} onClick={() => setComparing(!comparing)}>
              <Sparkles className="size-4" />
              {comparing ? "أخفِ المقترح" : "قارن بالمقترح"}
            </Button>
          }
        >
          {comparing ? (
            <div className="mb-4 flex flex-col gap-3 rounded-lg bg-muted p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="min-w-0 text-sm">
                الأرقام الزرقاء أسعار مقترحة، {SUGGESTED_AT}: محسوبة من أسعار القطع والتركيب والمصاعد الكاملة المنشورة في مصر. اضغط رقمًا لتأخذه.
              </p>
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setList(SUGGESTED)}>
                خذ المقترح كله
              </Button>
            </div>
          ) : null}
          <table className="w-full table-fixed border-collapse">
            <Columns head="w-[24%]" />
            <thead>
              <tr>
                <td />
                {LIFT_TIERS.map((t) => (
                  <th key={t} scope="col" className={cn(cell, "pb-2 text-center")}>
                    <span className="block text-sm font-bold">{TIER_AR[t].title}</span>
                    <span className={caption}>
                      {DOORS_AR[list.packages[t].doors]}، {MACHINE_AR[list.packages[t].machine]}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {LIFT_CAPACITIES.map((c) => (
                <tr key={c}>
                  <th scope="row" className={rowHead}>
                    {persons(c)}
                    <span className={caption}>{c} كجم</span>
                  </th>
                  {LIFT_TIERS.map((t) => (
                    <td key={t} className={cell}>
                      <PriceField
                        label={`${TIER_AR[t].title}، ${persons(c)}`}
                        value={list.packages[t].prices[c]}
                        odd={odd(t, c)}
                        suggested={hint(SUGGESTED.packages[t].prices[c])}
                        onChange={(v) => setPackage(t, { prices: { ...list.packages[t].prices, [c]: v } })}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-border">
                <th scope="row" className={cn(rowHead, "pt-3")}>
                  كل دور زيادة
                  <span className={caption}>ويُخصم لكل دور أقل</span>
                </th>
                {LIFT_TIERS.map((t) => (
                  <td key={t} className={cn(cell, "pt-3")}>
                    <PriceField
                      label={`${TIER_AR[t].title}، كل دور زيادة`}
                      value={list.packages[t].perFloor}
                      suggested={hint(SUGGESTED.packages[t].perFloor)}
                      onChange={(v) => setPackage(t, { perFloor: v })}
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Section>

        <div className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <CustomerView list={list} className="xl:sticky xl:top-20" />
        </div>

        <div className="min-w-0 space-y-6 xl:col-start-1">
          <QuickTools list={list} setList={setList} />

          <Section title="ماذا تشمل كل فئة؟" description="السعر الذي كتبته فوق هو لهذه الأبواب وهذه الماكينة.">
            <div className="space-y-4">
              {LIFT_TIERS.map((t) => (
                <div key={t} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[9rem_1fr_1fr]">
                  <p className="text-sm font-semibold">
                    {TIER_AR[t].title}
                    <span className={caption}>{TIER_AR[t].origin}</span>
                  </p>
                  <Pick<LiftDoors> label={`أبواب الفئة ${TIER_AR[t].title}`} value={list.packages[t].doors} options={DOOR_OPTIONS} onChange={(doors) => setPackage(t, { doors })} />
                  <Pick<LiftMachine> label={`ماكينة الفئة ${TIER_AR[t].title}`} value={list.packages[t].machine} options={MACHINE_OPTIONS} onChange={(machine) => setPackage(t, { machine })} />
                </div>
              ))}
            </div>
          </Section>

          <Section title="إذا غيّر العميل الأبواب أو الماكينة" description="الفرق يُضاف إلى سعر الفئة، ويُخصم منه إذا اختار الأقل.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-4">
                <p className="text-sm font-semibold">أبواب أوتوماتيك بدل نصف أوتوماتيك</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <p className="mb-1 text-xs text-muted-foreground">باب الكابينة</p>
                    <PriceField
                      label="باب الكابينة الأوتوماتيك"
                      value={list.automaticDoors.cabin}
                      suggested={hint(SUGGESTED.automaticDoors.cabin)}
                      onChange={(cabin) => setList({ ...list, automaticDoors: { ...list.automaticDoors, cabin } })}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-xs text-muted-foreground">باب كل وقفة</p>
                    <PriceField
                      label="الباب الأوتوماتيك لكل وقفة"
                      value={list.automaticDoors.perStop}
                      suggested={hint(SUGGESTED.automaticDoors.perStop)}
                      onChange={(perStop) => setList({ ...list, automaticDoors: { ...list.automaticDoors, perStop } })}
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {doorsExtra === null ? (
                    "اكتب سعر باب الوقفة ليظهر الاختيار للعميل."
                  ) : (
                    <>
                      المجموع لعمارة {floorsAr(REFERENCE_FLOORS)}: <b className="tabular-nums text-foreground">{egp(doorsExtra)}</b>
                    </>
                  )}
                </p>
              </div>
              <div className="rounded-lg border border-border p-4">
                <p className="text-sm font-semibold">ماكينة جيرلس بدل جير</p>
                <p className="mb-1 mt-3 text-xs text-muted-foreground">الفرق للمصعد كله</p>
                <PriceField label="فرق ماكينة الجيرلس" value={list.gearless} suggested={hint(SUGGESTED.gearless)} onChange={(gearless) => setList({ ...list, gearless })} />
              </div>
            </div>
          </Section>

          <Section title="الصيانة الشهرية" description="سعر عقد الصيانة في الشهر، حسب عدد الوقفات. يظهر في صفحة تكلفة الصيانة.">
            <table className="w-full table-fixed border-collapse">
              <Columns head="w-[28%]" />
              <thead>
                <tr>
                  <td />
                  {LIFT_TIERS.map((t) => (
                    <th key={t} scope="col" className={cn(cell, "pb-2 text-center text-sm font-bold")}>
                      {TIER_AR[t].title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {LIFT_MAINTENANCE_BANDS.map((b) => (
                  <tr key={b}>
                    <th scope="row" className={cn(rowHead, "pt-4")}>
                      {BAND_AR[b]}
                    </th>
                    {LIFT_TIERS.map((t) => (
                      <td key={t} className={cell}>
                        <PriceField
                          label={`صيانة ${TIER_AR[t].title}، ${BAND_AR[b]}`}
                          value={list.packages[t].maintenance[b]}
                          suggested={hint(SUGGESTED.packages[t].maintenance[b])}
                          onChange={(v) => setPackage(t, { maintenance: { ...list.packages[t].maintenance, [b]: v } })}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section title="حدود العرض" description="ما بعد هذه الأدوار لا يظهر له سعر، ويُطلب بعرض سعر.">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {LIFT_CAPACITIES.map((c) => (
                <div key={c} className="space-y-2">
                  <p className="text-sm font-medium">
                    {persons(c)}
                    <span className={caption}>{list.maxFloors[c] === MAX_LIFT_FLOORS ? "أي مبنى" : `حتى ${floorsAr(list.maxFloors[c])}`}</span>
                  </p>
                  <Stepper
                    label={`أعلى مبنى لكابينة ${persons(c)}`}
                    value={list.maxFloors[c]}
                    min={1}
                    max={MAX_LIFT_FLOORS}
                    onChange={(n) => setList({ ...list, maxFloors: { ...list.maxFloors, [c]: n } })}
                  />
                </div>
              ))}
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  ماكينة جير
                  <span className={caption}>حتى {floorsAr(list.gearedMaxFloors)}، ثم جيرلس</span>
                </p>
                <Stepper label="أعلى مبنى لماكينة الجير" value={list.gearedMaxFloors} min={1} max={MAX_LIFT_FLOORS} onChange={(gearedMaxFloors) => setList({ ...list, gearedMaxFloors })} />
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-sm font-medium">
                اتساع المدى المعروض
                <span className={caption}>العميل يرى «من … إلى …»: من السعر حتى أعلى منه بهذه النسبة.</span>
              </p>
              <Stepper label="اتساع المدى" suffix="%" value={list.spreadPercent} min={0} max={50} onChange={(spreadPercent) => setList({ ...list, spreadPercent })} />
            </div>
          </Section>
        </div>
      </div>

      <div className="sticky bottom-0 z-30 mt-6 rounded-t-lg border border-border bg-card/95 p-3 shadow-2 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={cn("min-w-0 flex-1 text-xs sm:text-sm", stale && !dirty ? "text-warning" : "text-muted-foreground")}>
            {dirty
              ? "تعديلات لم تُحفظ بعد"
              : age === null
                ? "لم تُحفظ أسعار بعد"
                : `آخر مراجعة ${daysAgoAr(age)}. `}
            {!dirty && age !== null ? <span className="hidden sm:inline">الأسعار تظهر في عناوين جوجل {REVIEWED_WITHIN_DAYS} يومًا بعد كل مراجعة.</span> : null}
          </p>
          <div className="flex items-center gap-2">
            {dirty ? (
              <Button type="button" variant="ghost" onClick={() => setList(JSON.parse(saved) as LiftPriceList)} disabled={saving}>
                <RotateCcw className="size-4" />
                تراجع
              </Button>
            ) : null}
            {dirty || age === null ? (
              <Button type="button" onClick={() => void save()} disabled={saving || !dirty}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                حفظ ونشر
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={() => void save()} disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                راجعتها، ما زالت صحيحة
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Moves many prices at once: by one real quotation, or by a percentage. */
function QuickTools({ list, setList }: { list: LiftPriceList; setList: (l: LiftPriceList) => void }) {
  const [percent, setPercent] = useState(5);
  const [quoted, setQuoted] = useState<LiftChoice>(() => packageChoice(list, "STANDARD", "450", REFERENCE_FLOORS));
  const [paid, setPaid] = useState<LiftAmount>(null);
  const estimate = liftEstimate(list, quoted);
  const price = liftPrice(list, quoted);
  const off = paid !== null && price !== null ? Math.round(((paid - price) / price) * 100) : null;
  const inside = paid !== null && estimate !== null && paid >= estimate.low && paid <= estimate.high;
  const one = paid === null ? null : fitPrices(list, quoted, paid);
  const all = paid === null ? null : fitPrices(list, quoted, paid, LIFT_TIERS);

  return (
    <Section title="اضبط الأسعار كلها مرة واحدة" icon={<SlidersHorizontal />}>
      <div className="space-y-5">
        <div className="rounded-lg border border-border p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Scale className="size-4 text-muted-foreground" />
            عندك عرض سعر حقيقي؟ اكتبه، والباقي يُضبط عليه
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">الأدوار فوق الأرضي</span>
              <Stepper label="أدوار العرض" value={quoted.floors} min={1} max={MAX_LIFT_FLOORS} onChange={(floors) => setQuoted({ ...quoted, floors })} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-sm text-muted-foreground">الأفراد</span>
              <div className="min-w-0 flex-1">
                <Pick<LiftCapacity> label="أفراد العرض" value={quoted.capacity} options={CAPACITY_OPTIONS} onChange={(capacity) => setQuoted({ ...quoted, capacity })} />
              </div>
            </div>
            <Pick<LiftTier>
              label="فئة العرض"
              value={quoted.tier}
              options={TIER_OPTIONS}
              onChange={(tier) => setQuoted({ ...quoted, tier, doors: list.packages[tier].doors, machine: list.packages[tier].machine })}
            />
            <Pick<LiftDoors> label="أبواب العرض" value={quoted.doors} options={DOOR_OPTIONS} onChange={(doors) => setQuoted({ ...quoted, doors })} />
            <Pick<LiftMachine> label="ماكينة العرض" value={quoted.machine} options={MACHINE_OPTIONS} onChange={(machine) => setQuoted({ ...quoted, machine })} />
            <PriceField label="سعر العرض الحقيقي" placeholder="سعر العرض بالجنيه" value={paid} onChange={setPaid} />
          </div>
          <p className="mt-3 text-sm">
            {estimate ? (
              <>
                الحاسبة تقول الآن <b className="tabular-nums">{estimate.low.toLocaleString("en-US")}</b> إلى <b className="tabular-nums">{egp(estimate.high)}</b>
                {off === null ? "." : inside ? "، والعرض داخل المدى." : `، والعرض ${off > 0 ? "أعلى" : "أقل"} بنسبة ${Math.abs(off)}%.`}
              </>
            ) : (
              "لا سعر لهذا المصعد في الجدول، فاكتب سعره أولًا."
            )}
          </p>
          {one && all && paid !== price ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setList(one)}>
                اضبط «{TIER_AR[quoted.tier].title}» عليه
              </Button>
              <Button type="button" variant="outline" onClick={() => setList(all)}>
                اضبط كل الفئات بنفس النسبة
              </Button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium">
            ارفع أو اخفض كل أسعار المصاعد
            <span className={caption}>مثلًا بعد تغيّر سعر الدولار</span>
          </p>
          <div className="flex items-center gap-3">
            <Stepper label="النسبة" suffix="%" value={percent} min={-30} max={30} onChange={setPercent} />
            <Button type="button" variant="outline" disabled={percent === 0} onClick={() => setList(changeAll(list, percent))}>
              طبّق
            </Button>
          </div>
        </div>
      </div>
    </Section>
  );
}

/** The table a customer sees, for one package, from the numbers on the screen. */
function CustomerView({ list, className }: { list: LiftPriceList; className?: string }) {
  const [tier, setTier] = useState<LiftTier>("STANDARD");
  const own = list.packages[tier];
  const sizes = LIFT_CAPACITIES.filter((c) => own.prices[c] !== null);
  const k = (n: number) => Math.round(n / 1000).toLocaleString("en-US");
  return (
    <Section title="ما يراه العميل" icon={<Eye />} description="يتغيّر مع كل رقم تكتبه، قبل الحفظ. بالألف جنيه." className={className}>
      <SegmentedControl value={tier} onChange={(v) => setTier(v as LiftTier)} options={LIFT_TIERS.map((t) => ({ value: t, label: TIER_AR[t].title }))} />
      <p className="mt-3 text-xs text-muted-foreground">
        أبواب {DOORS_AR[own.doors]}، ماكينة {MACHINE_AR[own.machine]}
      </p>
      {sizes.length ? (
        <table className="mt-3 w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="py-2 text-start font-medium">
                الأدوار
              </th>
              {sizes.map((c) => (
                <th key={c} scope="col" className="py-2 text-end font-medium">
                  {persons(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TABLE_FLOORS.map((f) => (
              <tr key={f} className={cn("border-b border-border last:border-0", f === REFERENCE_FLOORS && "bg-muted/60 font-semibold")}>
                <th scope="row" className="py-2 text-start font-medium">
                  {floorsAr(f)}
                </th>
                {sizes.map((c) => {
                  const e = liftEstimate(list, packageChoice(list, tier, c, f));
                  return (
                    <td key={c} className="py-2 text-end">
                      {e ? (
                        <>
                          {k(e.low)}
                          <span className={caption}>إلى {k(e.high)}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">لا أسعار في هذه الفئة، فلن تظهر للعميل.</p>
      )}
    </Section>
  );
}
