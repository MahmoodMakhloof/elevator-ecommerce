"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, ChevronDown, Info, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatedNumber } from "./AnimatedNumber";
import { BuildingGauge } from "./BuildingGauge";
import { cn, formatCurrency } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { apiClient } from "@/lib/api/client";
import {
  MAINTENANCE_BAND_LABELS,
  MAX_FLOORS,
  bookingHref,
  clampFloors,
  effectiveChoice,
  estimateSearch,
  initialEstimateQuery,
  isCellPriced,
  pricedOptions,
  minFloors,
  stopsForFloors,
} from "@/lib/calculator/estimate";
import {
  BUILDING_LABELS,
  BUILDING_TYPES,
  CAPACITIES,
  CAPACITY_PERSONS,
  TIERS,
  TIER_LABELS,
  type CalculatorBuildingType,
  type CalculatorConfig,
  type CalculatorEstimate,
  type Capacity,
  type DoorType,
  type EstimateQuery,
  type MachineType,
  type Tier,
} from "@/lib/calculator/types";
import type { CalculatorPreset } from "@/content/calculator/types";
import { arPersons } from "@/lib/i18n/plural";

const egp = (n: number) => formatCurrency(n, "ar");

function Chip({
  selected,
  muted,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  muted?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-lg border px-3 py-2 text-start text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:border-border-strong",
        muted && !selected && "text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Question({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2.5">
      <legend className="mb-2.5 flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs text-primary">
          {n}
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/**
 * The price calculator. Prices are worked out on the server from the admin's
 * rate card, which never reaches the browser: `config` only says which
 * choices are priced, and each set of choices is sent to the estimate
 * endpoint, which answers with a total range. With no card, or a combination
 * the card does not price, the result panel asks for a quote instead.
 * Server-rendered with the preset's estimate (`initial`) so the first price
 * is in the HTML.
 */
export function ElevatorCalculator({
  config,
  preset,
  initial,
}: {
  config: CalculatorConfig;
  preset: CalculatorPreset;
  initial: CalculatorEstimate | null;
}) {
  const isMaintenance = preset.mode === "maintenance";
  const modeEnabled = config.enabled && (isMaintenance ? config.maintenanceEnabled : config.elevatorEnabled);

  const start = initialEstimateQuery(config, preset);
  const [buildingType, setBuildingType] = useState<CalculatorBuildingType>(preset.buildingType);
  const [floors, setFloors] = useState<number>(preset.floors);
  const [capacity, setCapacity] = useState<Capacity>(start.mode === "installation" ? start.capacity : preset.capacity);
  const [tier, setTier] = useState<Tier>(start.tier);
  const [doorType, setDoorType] = useState<DoorType>("SEMI_AUTOMATIC");
  const [machineType, setMachineType] = useState<MachineType>("GEARED");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Which door and machine choices the owner's items price for this tier ×
  // capacity; an unpriced choice is disabled and falls back to a priced one.
  const options = useMemo(() => pricedOptions(config, tier, capacity), [config, tier, capacity]);
  const automaticAvailable = options.doors.includes("AUTOMATIC");
  const gearlessAvailable = options.machines.includes("GEARLESS");
  const { doorType: effectiveDoor, machineType: effectiveMachine } = effectiveChoice(options, doorType, machineType);

  const safeFloors = clampFloors(floors, buildingType);
  const stops = stopsForFloors(safeFloors, buildingType);

  const query: EstimateQuery = isMaintenance
    ? { mode: "maintenance", buildingType, floors: safeFloors, tier }
    : { mode: "installation", buildingType, floors: safeFloors, capacity, tier, doorType: effectiveDoor, machineType: effectiveMachine };
  const search = estimateSearch(query);

  // The estimate for `search`; while a newer one is on its way the last one
  // stays up, dimmed.
  const [result, setResult] = useState<{ search: string; estimate: CalculatorEstimate | null }>(() => ({
    search: estimateSearch(start),
    estimate: initial,
  }));
  useEffect(() => {
    if (!modeEnabled || search === result.search) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      apiClient
        .getCalculatorEstimate(search, ctrl.signal)
        .then((r) => setResult({ search, estimate: r.priced ? r : null }))
        .catch(() => {
          if (!ctrl.signal.aborted) setResult({ search, estimate: null });
        });
    }, 200);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, modeEnabled]);
  const pending = modeEnabled && result.search !== search;
  const estimate = isMaintenance ? null : result.estimate;
  const maintenance = isMaintenance ? result.estimate : null;

  // One event per settled estimate, not per keystroke, and not for the preset.
  const firstResult = useRef(true);
  useEffect(() => {
    if (firstResult.current) {
      firstResult.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      trackEvent(CONVERSION_EVENTS.calculatorEstimate, {
        mode: preset.mode,
        building_type: buildingType,
        stops,
        capacity_kg: isMaintenance ? undefined : capacity,
        tier,
        priced: Boolean(estimate || maintenance),
        value: estimate?.low ?? maintenance?.low,
        currency: estimate || maintenance ? "EGP" : undefined,
      });
    }, 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const href = bookingHref(isMaintenance ? "maintenance" : "installation", {
    buildingType,
    floors: safeFloors,
    capacity: isMaintenance ? undefined : capacity,
    doorType: isMaintenance ? undefined : effectiveDoor,
  });
  const onCta = () =>
    trackEvent(CONVERSION_EVENTS.calculatorCta, {
      mode: preset.mode,
      building_type: buildingType,
      stops,
      tier,
      priced: Boolean(estimate || maintenance),
    });

  const min = minFloors(buildingType);
  const setFloorsSafe = (n: number) => setFloors(Math.min(MAX_FLOORS, Math.max(min, n)));

  return (
    <section
      aria-label={isMaintenance ? "حاسبة تكلفة الصيانة الشهرية" : "حاسبة سعر الأسانسير"}
      className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-4 lg:grid-cols-5 lg:p-8"
    >
      {/* ── Questions ─────────────────────────────── */}
      <div className="space-y-4 lg:col-span-3">
        <Question n={1} title="نوع المبنى">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BUILDING_TYPES.map((b) => (
              <Chip
                key={b}
                selected={buildingType === b}
                onClick={() => {
                  setBuildingType(b);
                  setFloors((f) => clampFloors(f, b));
                }}
              >
                {BUILDING_LABELS[b]}
              </Chip>
            ))}
          </div>
        </Question>

        <Question n={2} title="عدد الأدوار فوق الأرضي">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="أقل"
              onClick={() => setFloorsSafe(safeFloors - 1)}
              disabled={safeFloors <= min}
            >
              <Minus className="size-4" />
            </Button>
            <input
              type="number"
              inputMode="numeric"
              min={min}
              max={MAX_FLOORS}
              value={floors}
              onChange={(e) => setFloors(e.target.value === "" ? min : Number(e.target.value))}
              onBlur={() => setFloors(safeFloors)}
              aria-label="عدد الأدوار"
              className="h-11 w-20 rounded-lg border bg-background text-center text-lg font-semibold tabular-nums"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="زيادة"
              onClick={() => setFloorsSafe(safeFloors + 1)}
              disabled={safeFloors >= MAX_FLOORS}
            >
              <Plus className="size-4" />
            </Button>
            <span className="text-sm text-muted-foreground">
              = <b key={stops} className="calc-tick inline-block font-semibold tabular-nums text-foreground">{stops}</b> وقفات (بالأرضي)
            </span>
          </div>
        </Question>

        {!isMaintenance && (
          <Question n={3} title="الحمولة">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CAPACITIES.map((c) => (
                <Chip
                  key={c}
                  selected={capacity === c}
                  muted={config.enabled && !isCellPriced(config, tier, c)}
                  onClick={() => setCapacity(c)}
                >
                  <span className="block tabular-nums">{c} كجم</span>
                  <span className="block text-xs opacity-80">{arPersons(CAPACITY_PERSONS[c])}</span>
                </Chip>
              ))}
            </div>
          </Question>
        )}

        <Question n={isMaintenance ? 3 : 4} title="الفئة">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {TIERS.map((t) => (
              <Chip
                key={t}
                selected={tier === t}
                muted={config.enabled && !isMaintenance && !isCellPriced(config, t, capacity)}
                onClick={() => setTier(t)}
              >
                <span className="block">{TIER_LABELS[t].title}</span>
                <span className="block text-xs opacity-80">{TIER_LABELS[t].hint}</span>
              </Chip>
            ))}
          </div>
        </Question>

        {!isMaintenance && (
          <div className="rounded-lg border">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((o) => !o)}
              className="flex min-h-11 w-full items-center justify-between px-4 py-2 text-sm font-semibold"
            >
              خيارات متقدمة
              <ChevronDown className={cn("size-4 transition-transform", advancedOpen && "rotate-180")} />
            </button>
            {advancedOpen && (
              <div className="space-y-4 border-t p-4">
                <div className="space-y-2">
                  <p className="text-sm font-medium">نوع الأبواب</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Chip
                      selected={effectiveDoor === "SEMI_AUTOMATIC"}
                      disabled={config.enabled && !options.doors.includes("SEMI_AUTOMATIC")}
                      onClick={() => setDoorType("SEMI_AUTOMATIC")}
                    >
                      نصف أوتوماتيك
                    </Chip>
                    <Chip
                      selected={effectiveDoor === "AUTOMATIC"}
                      disabled={config.enabled && !automaticAvailable}
                      onClick={() => setDoorType("AUTOMATIC")}
                    >
                      أوتوماتيك
                    </Chip>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">نوع الماكينة</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Chip
                      selected={effectiveMachine === "GEARED"}
                      disabled={config.enabled && !options.machines.includes("GEARED")}
                      onClick={() => setMachineType("GEARED")}
                    >
                      جير
                    </Chip>
                    <Chip
                      selected={effectiveMachine === "GEARLESS"}
                      disabled={config.enabled && !gearlessAvailable}
                      onClick={() => setMachineType("GEARLESS")}
                    >
                      جيرلس
                    </Chip>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Result ────────────────────────────────── */}
      <div className="lg:col-span-2">
        <div
          className="sticky top-24 space-y-4 rounded-lg bg-ink p-5 text-ink-foreground"
          aria-live="polite"
          aria-busy={pending}
        >
          <BuildingGauge floors={safeFloors} />
          <p className="flex items-center gap-2 text-sm text-ink-foreground/70">
            <Calculator className="size-4" />
            {isMaintenance ? "تكلفة الصيانة الشهرية التقريبية" : "السعر التقريبي بالتركيب"}
          </p>

          {estimate ? (
            <p
              key="est"
              className={cn(
                "calc-reveal",
                "text-2xl font-bold tabular-nums text-electric transition-opacity sm:text-3xl",
                pending && "opacity-50",
              )}
            >
              <AnimatedNumber value={estimate.low} format={egp} /> – <AnimatedNumber value={estimate.high} format={egp} />
            </p>
          ) : maintenance ? (
            <>
              <p
                key="mnt"
                className={cn(
                  "calc-reveal",
                  "text-2xl font-bold tabular-nums text-electric transition-opacity sm:text-3xl",
                  pending && "opacity-50",
                )}
              >
                <AnimatedNumber value={maintenance.low} format={egp} /> – <AnimatedNumber value={maintenance.high} format={egp} />
                <span className="text-base font-medium text-ink-foreground/70"> / شهريًا</span>
              </p>
              <p className="text-sm text-ink-foreground/80">
                {maintenance.band && <>شريحة {MAINTENANCE_BAND_LABELS[maintenance.band]} · </>}فئة {TIER_LABELS[tier].title}
              </p>
            </>
          ) : (
            <p className="text-base leading-relaxed">
              {modeEnabled
                ? "السعر لهذا الاختيار غير متاح حاليًا. جرّب فئة أو حمولة أخرى، أو اطلب عروضًا من الشركات مباشرة."
                : "نحدّث الأسعار حاليًا. أرسل بيانات مبناك، فتصلك عروض من فنيين وشركات موثّقين."}
            </p>
          )}

          {(estimate || maintenance) && (
            <p className="flex gap-1.5 text-xs leading-relaxed text-ink-foreground/70">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              سعر استرشادي من جدول الأسعار الذي تنشره مونترا، دون الأعمال المدنية. السعر النهائي تحدده عروض الشركات بعد
              معاينة الموقع.
            </p>
          )}
          {buildingType === "HOSPITAL" && !isMaintenance && (
            <p className="text-xs leading-relaxed text-ink-foreground/70">
              مصاعد المستشفيات ونقل الأسرّة تُصمَّم حسب مواصفات المبنى — المعاينة تحدد المقاس والحمولة المناسبين.
            </p>
          )}

          <Button asChild variant="electric" size="lg" className="w-full">
            <Link href={href} onClick={onCta}>
              {isMaintenance ? "اطلب عروض شركات الصيانة" : "اطلب عروض شركات التركيب"}
              <ArrowRight className="size-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
