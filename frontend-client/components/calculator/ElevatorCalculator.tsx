"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, ChevronDown, Info, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import {
  MAINTENANCE_BAND_LABELS,
  MAX_FLOORS,
  bookingHref,
  clampFloors,
  computeElevatorEstimate,
  computeMaintenanceEstimate,
  firstPricedCell,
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
  type Capacity,
  type DoorType,
  type MachineType,
  type Tier,
} from "@/lib/calculator/types";
import type { CalculatorPreset } from "@/content/calculator/types";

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
 * The price calculator. Every number comes from the admin's rate card
 * (`config`); with no card, or a combination the card does not price, the
 * result panel asks for a quote instead of showing a partial number.
 * Server-rendered with the page's preset so the first estimate is in the HTML.
 */
export function ElevatorCalculator({
  config,
  preset,
}: {
  config: CalculatorConfig;
  preset: CalculatorPreset;
}) {
  const rates = config.enabled ? config.rates : null;
  const isMaintenance = preset.mode === "maintenance";
  const modeEnabled = config.enabled && (isMaintenance ? config.maintenanceEnabled : config.elevatorEnabled);

  const start = isMaintenance ? preset : { ...preset, ...firstPricedCell(rates, preset) };
  const [buildingType, setBuildingType] = useState<CalculatorBuildingType>(preset.buildingType);
  const [floors, setFloors] = useState<number>(preset.floors);
  const [capacity, setCapacity] = useState<Capacity>(start.capacity);
  const [tier, setTier] = useState<Tier>(start.tier);
  const [doorType, setDoorType] = useState<DoorType>("SEMI_AUTOMATIC");
  const [machineType, setMachineType] = useState<MachineType>("GEARED");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Which door and machine choices the owner's items price for this tier ×
  // capacity; an unpriced choice is disabled and falls back to a priced one.
  const options = useMemo(() => pricedOptions(rates, tier, capacity), [rates, tier, capacity]);
  const automaticAvailable = options.doors.includes("AUTOMATIC");
  const gearlessAvailable = options.machines.includes("GEARLESS");
  const effectiveDoor: DoorType = options.doors.includes(doorType) ? doorType : (options.doors[0] ?? "SEMI_AUTOMATIC");
  const effectiveMachine: MachineType = options.machines.includes(machineType)
    ? machineType
    : (options.machines[0] ?? "GEARED");

  const safeFloors = clampFloors(floors, buildingType);
  const stops = stopsForFloors(safeFloors, buildingType);

  const estimate = useMemo(
    () =>
      isMaintenance
        ? null
        : computeElevatorEstimate(
            { buildingType, floors: safeFloors, capacity, tier, doorType: effectiveDoor, machineType: effectiveMachine },
            rates,
          ),
    [isMaintenance, buildingType, safeFloors, capacity, tier, effectiveDoor, effectiveMachine, rates],
  );
  const maintenance = useMemo(
    () => (isMaintenance ? computeMaintenanceEstimate({ buildingType, floors: safeFloors, tier }, rates) : null),
    [isMaintenance, buildingType, safeFloors, tier, rates],
  );

  // One event per settled estimate, not per keystroke, and not for the preset.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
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
    }, 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingType, safeFloors, capacity, tier, effectiveDoor, effectiveMachine]);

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
              aria-label="أكتر"
              onClick={() => setFloorsSafe(safeFloors + 1)}
              disabled={safeFloors >= MAX_FLOORS}
            >
              <Plus className="size-4" />
            </Button>
            <span className="text-sm text-muted-foreground">
              = {stops} وقفات (بالأرضي)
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
                  muted={Boolean(rates) && !isCellPriced(rates, tier, c)}
                  onClick={() => setCapacity(c)}
                >
                  <span className="block tabular-nums">{c} كجم</span>
                  <span className="block text-xs opacity-80">{CAPACITY_PERSONS[c]} أفراد</span>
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
                muted={Boolean(rates) && !isMaintenance && !isCellPriced(rates, t, capacity)}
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
                      disabled={Boolean(rates) && !options.doors.includes("SEMI_AUTOMATIC")}
                      onClick={() => setDoorType("SEMI_AUTOMATIC")}
                    >
                      نصف أوتوماتيك
                    </Chip>
                    <Chip
                      selected={effectiveDoor === "AUTOMATIC"}
                      disabled={Boolean(rates) && !automaticAvailable}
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
                      disabled={Boolean(rates) && !options.machines.includes("GEARED")}
                      onClick={() => setMachineType("GEARED")}
                    >
                      جير
                    </Chip>
                    <Chip
                      selected={effectiveMachine === "GEARLESS"}
                      disabled={Boolean(rates) && !gearlessAvailable}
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
        <div className="sticky top-24 space-y-4 rounded-lg bg-ink p-5 text-ink-foreground" aria-live="polite">
          <p className="flex items-center gap-2 text-sm text-ink-foreground/70">
            <Calculator className="size-4" />
            {isMaintenance ? "تكلفة الصيانة الشهرية التقريبية" : "السعر التقريبي بالتركيب"}
          </p>

          {estimate ? (
            <>
              <p className="text-2xl font-bold tabular-nums text-electric sm:text-3xl">
                {egp(estimate.low)} – {egp(estimate.high)}
              </p>
              <table className="w-full text-sm">
                <caption className="sr-only">تفاصيل السعر</caption>
                <tbody>
                  {estimate.lines.map((l) => (
                    <tr key={l.key} className="border-b border-ink-foreground/10 last:border-0">
                      <th scope="row" className="py-2 pe-2 text-start font-normal text-ink-foreground/80">
                        {l.labelAr}
                      </th>
                      <td className="py-2 text-end tabular-nums">{egp(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : maintenance ? (
            <>
              <p className="text-2xl font-bold tabular-nums text-electric sm:text-3xl">
                {egp(maintenance.low)} – {egp(maintenance.high)}
                <span className="text-base font-medium text-ink-foreground/70"> / شهريًا</span>
              </p>
              <p className="text-sm text-ink-foreground/80">
                شريحة {MAINTENANCE_BAND_LABELS[maintenance.band]} · فئة {TIER_LABELS[tier].title}
              </p>
            </>
          ) : (
            <p className="text-base leading-relaxed">
              {modeEnabled
                ? "السعر للاختيار ده مش متاح حاليًا. جرّب فئة أو حمولة تانية، أو اطلب عرض سعر وهنرد عليك."
                : "بنحدّث الأسعار حاليًا. ابعت بيانات مبناك واطلب عرض سعر، وفريق مونترا هيرد عليك بالسعر."}
            </p>
          )}

          {(estimate || maintenance) && (
            <p className="flex gap-1.5 text-xs leading-relaxed text-ink-foreground/70">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              سعر استرشادي من جدول أسعار مونترا الحالي، من غير الأعمال المدنية. السعر النهائي في عرض مكتوب بعد
              المعاينة.
            </p>
          )}
          {buildingType === "HOSPITAL" && !isMaintenance && (
            <p className="text-xs leading-relaxed text-ink-foreground/70">
              مصاعد المستشفيات ونقل الأسرّة بتتصمم حسب مواصفات المبنى — المعاينة بتحدد المقاس والحمولة المناسبين.
            </p>
          )}

          <Button asChild variant="electric" size="lg" className="w-full">
            <Link href={href} onClick={onCta}>
              {estimate || maintenance ? "احجز عرض سعر نهائي" : "اطلب عرض سعر"}
              <ArrowRight className="size-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
