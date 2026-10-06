"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, ChevronDown, Info, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Table, TBody, TD, TH, TR } from "@/components/ui/table";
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

/** One option of a segmented choice: a pressed/unpressed `Button`, 44px tall. */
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
    <Button
      type="button"
      variant={selected ? "default" : "outline"}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-auto min-h-11 w-full flex-col items-start justify-center gap-0.5 whitespace-normal px-3 py-2 text-start text-small font-medium disabled:cursor-not-allowed disabled:opacity-40",
        muted && !selected && "text-muted-foreground",
      )}
    >
      {children}
    </Button>
  );
}

function Question({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 flex items-center gap-2 text-body font-semibold text-foreground">
        <span className="flex size-7 items-center justify-center rounded-full bg-accent text-caption font-semibold text-accent-foreground">
          {n}
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** "low – high" on one line where it fits; each figure stays whole when it wraps. */
function Range({ low, high }: { low: number; high: number }) {
  return (
    <>
      <span className="whitespace-nowrap">{egp(low)}</span> – <span className="whitespace-nowrap">{egp(high)}</span>
    </>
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

  const tierRates = rates?.tiers[tier];
  const automaticAvailable = tierRates?.automaticDoorPerStop != null;
  const gearlessAvailable = tierRates?.gearlessFlat != null;
  const effectiveDoor: DoorType = automaticAvailable ? doorType : "SEMI_AUTOMATIC";
  const effectiveMachine: MachineType = gearlessAvailable ? machineType : "GEARED";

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

  const priced = Boolean(estimate || maintenance);
  const range = estimate ?? maintenance;
  const ctaLabel = priced ? "احجز معاينة" : "اطلب عرض سعر";

  return (
    <section
      aria-label={isMaintenance ? "حاسبة تكلفة الصيانة الشهرية" : "حاسبة سعر الأسانسير"}
      className="grid gap-6 lg:grid-cols-5 lg:gap-8"
    >
      {/* ── Questions ─────────────────────────────── */}
      <Card className="space-y-7 p-5 md:p-6 lg:col-span-3 lg:p-8">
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
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              aria-label="أقل"
              onClick={() => setFloorsSafe(safeFloors - 1)}
              disabled={safeFloors <= min}
            >
              <Minus />
            </Button>
            <Input
              type="number"
              inputMode="numeric"
              min={min}
              max={MAX_FLOORS}
              value={floors}
              onChange={(e) => setFloors(e.target.value === "" ? min : Number(e.target.value))}
              onBlur={() => setFloors(safeFloors)}
              aria-label="عدد الأدوار"
              className="w-20 px-2 text-center text-h3 tabular-nums md:text-h3"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              aria-label="أكتر"
              onClick={() => setFloorsSafe(safeFloors + 1)}
              disabled={safeFloors >= MAX_FLOORS}
            >
              <Plus />
            </Button>
            <span className="text-small text-muted-foreground">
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
                  <span className="block text-caption opacity-80">{CAPACITY_PERSONS[c]} أفراد</span>
                </Chip>
              ))}
            </div>
          </Question>
        )}

        <Question n={isMaintenance ? 3 : 4} title="الفئة">
          <div className="grid gap-2 sm:grid-cols-3">
            {TIERS.map((t) => (
              <Chip
                key={t}
                selected={tier === t}
                muted={Boolean(rates) && !isMaintenance && !isCellPriced(rates, t, capacity)}
                onClick={() => setTier(t)}
              >
                <span className="block">{TIER_LABELS[t].title}</span>
                <span className="block text-caption opacity-80">{TIER_LABELS[t].hint}</span>
              </Chip>
            ))}
          </div>
        </Question>

        {!isMaintenance && (
          <div className="rounded border border-border">
            <Button
              type="button"
              variant="ghost"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((o) => !o)}
              className="h-auto min-h-11 w-full justify-between px-4 py-2 text-small"
            >
              خيارات متقدمة
              <ChevronDown className={cn("transition-transform", advancedOpen && "rotate-180")} />
            </Button>
            {advancedOpen && (
              <div className="space-y-4 border-t border-border p-4">
                <div className="space-y-2">
                  <p className="text-small font-medium">نوع الأبواب</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Chip selected={effectiveDoor === "SEMI_AUTOMATIC"} onClick={() => setDoorType("SEMI_AUTOMATIC")}>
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
                  <p className="text-small font-medium">نوع الماكينة</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Chip selected={effectiveMachine === "GEARED"} onClick={() => setMachineType("GEARED")}>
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
      </Card>

      {/* ── Result ────────────────────────────────── */}
      <div className="lg:col-span-2">
        <div className="space-y-4 lg:sticky lg:top-24" aria-live="polite">
          <Card className="space-y-4 border-transparent bg-navy p-5 text-navy-foreground shadow-md md:p-6">
            <p className="flex items-center gap-2 text-small text-navy-foreground/75">
              <Calculator className="size-4" aria-hidden />
              {isMaintenance ? "تكلفة الصيانة الشهرية التقريبية" : "السعر التقريبي بالتركيب"}
            </p>

            {estimate ? (
              <p className="text-display tabular-nums text-navy-foreground">
                <Range low={estimate.low} high={estimate.high} />
              </p>
            ) : maintenance ? (
              <>
                <p className="text-display tabular-nums text-navy-foreground">
                  <Range low={maintenance.low} high={maintenance.high} />
                  <span className="text-body font-medium text-navy-foreground/75"> / شهريًا</span>
                </p>
                <p className="text-small text-navy-foreground/80">
                  شريحة {MAINTENANCE_BAND_LABELS[maintenance.band]} · فئة {TIER_LABELS[tier].title}
                </p>
              </>
            ) : (
              <p className="text-body">
                {modeEnabled
                  ? "السعر للاختيار ده مش متاح حاليًا. جرّب فئة أو حمولة تانية، أو اطلب عرض سعر وهنرد عليك."
                  : "بنحدّث الأسعار حاليًا. ابعت بيانات مبناك واطلب عرض سعر، وفريق مونترا هيرد عليك بالسعر."}
              </p>
            )}

            {(estimate || maintenance) && (
              <p className="flex gap-1.5 text-caption leading-relaxed text-navy-foreground/75">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                سعر استرشادي من جدول أسعار مونترا الحالي، من غير الأعمال المدنية. السعر النهائي في عرض مكتوب بعد
                المعاينة.
              </p>
            )}
            {buildingType === "HOSPITAL" && !isMaintenance && (
              <p className="text-caption leading-relaxed text-navy-foreground/75">
                مصاعد المستشفيات ونقل الأسرّة بتتصمم حسب مواصفات المبنى — المعاينة بتحدد المقاس والحمولة المناسبين.
              </p>
            )}

            {/* Phones get this action in the sticky bar below; one electric CTA per screen. */}
            <Button asChild variant="electric" size="lg" className="hidden w-full md:inline-flex">
              <Link href={href} onClick={onCta}>
                {ctaLabel}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
          </Card>

          {estimate && (
            <div className="space-y-2">
              <h3 className="text-small font-semibold text-foreground">تفاصيل السعر</h3>
              <Table>
                <caption className="sr-only">تفاصيل السعر</caption>
                <TBody>
                  {estimate.lines.map((l) => (
                    <TR key={l.key}>
                      <TH scope="row" className="font-normal text-muted-foreground">
                        {l.labelAr}
                      </TH>
                      <TD className="text-end font-medium tabular-nums">{egp(l.amount)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      <StickyActionBar>
        <div className="flex min-w-0 items-center gap-3">
          {range ? (
            <div className="min-w-0 flex-1">
              <p className="text-caption text-muted-foreground">
                {isMaintenance ? "تقريبًا شهريًا" : "السعر التقريبي"}
              </p>
              <p className="text-small font-semibold leading-snug tabular-nums text-foreground">
                <Range low={range.low} high={range.high} />
              </p>
            </div>
          ) : null}
          <Button asChild variant="electric" size="touch" className={cn(range ? "shrink-0" : "w-full")}>
            <Link href={href} onClick={onCta}>
              {ctaLabel}
              <ArrowRight className="rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </StickyActionBar>
    </section>
  );
}
