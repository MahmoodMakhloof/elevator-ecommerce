"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Info, Minus, Plus, RefreshCw, Share2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import type { CalculatorPreset } from "@/content/calculator/types";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { trackEvent } from "@/lib/analytics/track";
import { requestHref } from "@/lib/calculator/link";
import {
  LIFT_CAPACITIES,
  LIFT_MAINTENANCE_BANDS,
  LIFT_TIERS,
  liftEstimate,
  maintenanceBandOf,
  maintenanceEstimate,
  stopsOf,
  type LiftCapacity,
  type LiftDoors,
  type LiftMachine,
  type LiftPriceList,
  type LiftRange,
  type LiftTier,
} from "@/lib/calculator/price";
import {
  LIFT_BUILDINGS,
  cabinsFor,
  clampLiftFloors,
  inBuilding,
  liftAddress,
  liftInAddress,
  perFlat,
  priceChange,
  wishedLift,
  type LiftBuilding,
  type LiftWish,
} from "@/lib/calculator/wish";
import { BAND_AR, BUILDING_AR, DOORS_AR, MACHINE_AR, TIER_AR, arFloors, arPeople, flatsAr, num, specAr, stopsAr } from "@/lib/calculator/words";
import { SITE_URL } from "@/lib/seo/site";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./AnimatedNumber";
import { CabinPlan, CABIN_SIZE, DoorPicture, MachinePicture } from "./LiftPictures";
import { LiftDrawing } from "./LiftDrawing";

const DOORS = ["SEMI_AUTOMATIC", "AUTOMATIC"] as const;
const MACHINES = ["GEARED", "GEARLESS"] as const;
const other = <T,>(among: readonly T[], now: T): T => among[(among.indexOf(now) + 1) % among.length];

/** «476 ألف», «1.01 مليون»: a price under a package's name. */
const short = (n: number) => (n >= 1_000_000 ? `${Number((n / 1_000_000).toFixed(2))} مليون` : `${num(Math.round(n / 1000))} ألف`);
/** «يزيد 180,000», «يوفّر 54,000»: what an option does to the price. */
const changeAr = (by: number) => {
  const n = Math.round(Math.abs(by) / 1000) * 1000;
  return n === 0 ? "بنفس السعر" : `${by > 0 ? "يزيد" : "يوفّر"} ${num(n)}`;
};

/**
 * The lift price calculator. The visitor's building is drawn and changed by hand, and every price is worked out here,
 * from the owner's published list, while it is being touched. The first price is in the page's HTML. What the list does
 * not price is said to need a quotation, never guessed.
 */
export function ElevatorCalculator({ list, preset }: { list: LiftPriceList; preset: CalculatorPreset }) {
  const maintenance = preset.mode === "maintenance";
  const [wish, setWish] = useState<LiftWish>(() => ({ building: preset.building, floors: preset.floors, tier: preset.tier, capacity: preset.capacity, doors: null, machine: null }));
  // The page starts from a cabin of its own; another kind of building starts from its usual one until he picks one.
  const cabinPicked = useRef(false);
  const change = (patch: Partial<LiftWish>) => {
    if (patch.capacity) cabinPicked.current = true;
    setWish((w) => ({ ...w, ...patch }));
  };
  const setBuilding = (building: LiftBuilding) => setWish((w) => ({ ...inBuilding(w, building), capacity: cabinPicked.current ? w.capacity : null }));

  const lift = wishedLift(list, wish);
  const { floors } = lift;
  const estimateOf = (tier: LiftTier): LiftRange | null => (maintenance ? maintenanceEstimate(list, tier, floors) : liftEstimate(list, wishedLift(list, wish, tier)));
  const range = estimateOf(wish.tier);
  // Something is priced, if not this lift.
  const priced = LIFT_TIERS.some((t) => Object.values(list.packages[t][maintenance ? "maintenance" : "prices"]).some((n) => n !== null));

  // A price-table cell, or a price someone sent: the lift is in the fragment.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const read = () => {
      const said = liftInAddress(window.location.hash);
      if (!said) return;
      if (said.capacity) cabinPicked.current = true;
      setWish((w) => ({ ...w, doors: null, machine: null, ...(said.building && { capacity: null }), ...said }));
      box.current?.scrollIntoView({ block: "start" });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  // One event per settled choice, not per floor on the way, and not for the one the page opens with.
  const opened = useRef(true);
  useEffect(() => {
    if (opened.current) {
      opened.current = false;
      return;
    }
    const t = window.setTimeout(
      () =>
        trackEvent(CONVERSION_EVENTS.calculatorEstimate, {
          mode: preset.mode,
          building_type: wish.building,
          stops: stopsOf(floors),
          capacity_kg: maintenance ? undefined : Number(lift.capacity),
          tier: wish.tier,
          priced: !!range,
          value: range?.low,
          currency: range ? "EGP" : undefined,
        }),
      1000,
    );
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wish]);

  const href = requestHref(wish.building, floors, maintenance ? undefined : lift);
  const onRequest = () => trackEvent(CONVERSION_EVENTS.calculatorCta, { mode: preset.mode, building_type: wish.building, stops: stopsOf(floors), tier: wish.tier, priced: !!range });
  const request = maintenance ? "اطلب عروض شركات الصيانة" : "اطلب عروض شركات التركيب";

  // On a phone the price and its button stay in sight while the choices under it are made.
  const answer = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState(false);
  useEffect(() => {
    const seen = new Map<Element, boolean>();
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      setBar(!seen.get(answer.current!) && !!seen.get(box.current!));
    });
    if (answer.current) watch.observe(answer.current);
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const perFloor = maintenance ? null : priceChange(list, lift, { floors: floors + 1 });
  const lowText = range ? num(range.low) : "";

  return (
    <section
      ref={box}
      aria-label={maintenance ? "حاسبة تكلفة الصيانة الشهرية" : "حاسبة سعر الأسانسير"}
      className="grid scroll-mt-20 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-6"
    >
      <div className="lg:sticky lg:top-24 lg:order-2 lg:self-start">
        <div className="rounded-xl bg-ink p-4 text-ink-foreground sm:p-5">
          <div ref={answer} className="mb-4" aria-live="polite">
            {range ? (
              <>
                <p className="flex min-h-7 items-center justify-between gap-2 text-sm text-ink-foreground/80">
                  {maintenance ? "تكلفة الصيانة في الشهر" : "السعر التقريبي بالتوريد والتركيب"}
                  <Moved value={range.low} />
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                  <AnimatedNumber value={range.low} format={num} />
                  <span className="mx-2 text-base font-medium text-ink-foreground/70">إلى</span>
                  <AnimatedNumber value={range.high} format={num} />
                  <span className="ms-2 text-base font-medium text-ink-foreground/70">ج.م</span>
                </p>
                {maintenance ? (
                  <p className="mt-1 text-sm text-ink-foreground/80">
                    في السنة من {num(range.low * 12)} إلى {num(range.high * 12)} ج.م
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-base leading-relaxed">
                {priced
                  ? "هذا المصعد يحتاج إلى عرض سعر من الشركات، لأن مواصفاته تُحدَّد بعد المعاينة."
                  : "نحدّث الأسعار حاليًا. أرسل بيانات مبناك، فتصلك عروض من فنيين وشركات موثّقين."}
              </p>
            )}
          </div>

          <Segments
            label="نوع المبنى"
            value={wish.building}
            onChange={setBuilding}
            options={LIFT_BUILDINGS.map((b) => ({ id: b, title: BUILDING_AR[b] }))}
          />

          <LiftDrawing
            building={wish.building}
            floors={floors}
            capacity={maintenance ? null : lift.capacity}
            doors={lift.doors}
            machine={lift.machine}
            onFloors={(n) => change({ floors: clampLiftFloors(n, wish.building) })}
            note={perFloor ? <p className="text-xs leading-snug text-ink-foreground/70">الدور يزيد {short(perFloor)}</p> : null}
          />

          {maintenance ? null : (
            <div className="grid grid-cols-3 gap-2">
              <Part label="الكابينة" value={arPeople(lift.capacity)} next={() => change({ capacity: other(cabinsFor(list, wish.tier, floors), lift.capacity) ?? null })} />
              <Part label="الأبواب" value={DOORS_AR[lift.doors].title} next={() => change({ doors: other(DOORS, lift.doors) })} disabled={priceChange(list, lift, { doors: other(DOORS, lift.doors) }) === null} />
              <Part label="الماكينة" value={MACHINE_AR[lift.machine].title} next={() => change({ machine: other(MACHINES, lift.machine) })} disabled={priceChange(list, lift, { machine: other(MACHINES, lift.machine) }) === null} />
            </div>
          )}

          <div className="mt-3">
            <Segments
              label="الفئة"
              value={wish.tier}
              onChange={(tier) => change({ tier })}
              options={LIFT_TIERS.map((t) => {
                const r = estimateOf(t);
                return { id: t, title: TIER_AR[t].title, under: r ? (maintenance ? num(r.low) : short(r.low)) : priced ? "بعرض سعر" : undefined };
              })}
            />
          </div>

          {range && !maintenance && wish.building === "RESIDENTIAL" ? <Flats range={range} floors={floors} /> : null}

          <div className="mt-4 flex gap-2">
            <Button asChild variant="electric" size="lg" className="min-w-0 flex-1">
              <Link href={href} onClick={onRequest}>
                {request}
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
            {range ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="شارك السعر"
                className="size-12 border-ink-foreground/30 bg-transparent text-ink-foreground hover:bg-ink-foreground/10"
                onClick={() =>
                  void share(
                    maintenance
                      ? `صيانة أسانسير ${stopsAr(stopsOf(floors))}: من ${lowText} إلى ${num(range.high)} ج.م في الشهر`
                      : `أسانسير ${arFloors(floors)} لـ${arPeople(lift.capacity)}، ${specAr(lift)}: من ${lowText} إلى ${num(range.high)} ج.م بالتوريد والتركيب`,
                    `${SITE_URL}${maintenance ? window.location.pathname : "/elevator-price-calculator"}#${liftAddress(maintenance ? { floors, tier: wish.tier, building: wish.building } : { ...lift, building: wish.building })}`,
                  )
                }
              >
                <Share2 className="size-4" />
              </Button>
            ) : null}
          </div>
          {range ? (
            <p className="mt-3 flex gap-2 text-xs leading-relaxed text-ink-foreground/70">
              <Info className="mt-1 size-4 shrink-0" />
              سعر استرشادي من جدول أسعار مونترا، دون الأعمال المدنية. السعر النهائي تحدده عروض الشركات بعد المعاينة.
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-4 lg:order-1">
        {maintenance ? (
          <MonthlyTable list={list} floors={floors} tier={wish.tier} />
        ) : (
          <>
            <Choices title="حجم الكابينة" note={cabinNote(list, wish, lift.capacity)} className="grid-cols-2 sm:grid-cols-4">
              {LIFT_CAPACITIES.map((c) => {
                const offered = cabinsFor(list, wish.tier, floors).includes(c);
                const by = priceChange(list, lift, { capacity: c });
                return (
                  <Option
                    key={c}
                    tall
                    picture={<CabinPlan capacity={c} />}
                    title={arPeople(c)}
                    hint={`${c} كجم، ${CABIN_SIZE[c].join(" × ")} م`}
                    selected={lift.capacity === c}
                    disabled={priced && !offered}
                    change={!priced ? null : !offered ? (floors > list.maxFloors[c] ? `حتى ${arFloors(list.maxFloors[c])}` : "بعرض سعر") : by === null ? null : changeAr(by)}
                    onClick={() => change({ capacity: c })}
                  />
                );
              })}
            </Choices>
            <Choices title="أبواب الأدوار" className="grid-cols-1 sm:grid-cols-2">
              {DOORS.map((d) => (
                <Option key={d} picture={<DoorPicture doors={d} open={lift.doors === d} />} title={DOORS_AR[d].title} hint={DOORS_AR[d].hint} {...optionOf(list, lift, "doors", d, priced)} onClick={() => change({ doors: d })} />
              ))}
            </Choices>
            <Choices title="الماكينة" className="grid-cols-1 sm:grid-cols-2">
              {MACHINES.map((m) => (
                <Option key={m} picture={<MachinePicture machine={m} />} title={MACHINE_AR[m].title} hint={MACHINE_AR[m].hint} {...optionOf(list, lift, "machine", m, priced)} onClick={() => change({ machine: m })} />
              ))}
            </Choices>
            <Packages list={list} wish={wish} onPick={(tier) => change({ tier, doors: null, machine: null })} />
          </>
        )}
        {wish.building === "HOSPITAL" && !maintenance ? (
          <p className="rounded-lg border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
            كابينة 13 فردًا تتسع لنقّالة. مصعد الأسرّة أكبر منها، ويُصمَّم حسب المبنى، فاطلب له عرض سعر.
          </p>
        ) : null}
      </div>

      {bar ? (
        <div data-page-bar className="fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-40 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2 lg:hidden">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">
              {range ? (
                <>
                  {TIER_AR[wish.tier].title}، {arFloors(floors)}
                  <b className="block whitespace-nowrap text-base font-bold tabular-nums text-foreground">
                    {lowText} <span className="text-xs font-medium text-muted-foreground">إلى {num(range.high)} ج.م</span>
                  </b>
                </>
              ) : (
                "يحتاج إلى عرض سعر"
              )}
            </p>
            <Button asChild variant="electric">
              <Link href={href} onClick={onRequest}>
                اطلب العروض
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** The phone's own share sheet, or the link copied. */
async function share(text: string, url: string) {
  trackEvent(CONVERSION_EVENTS.calculatorShare, {});
  try {
    if (navigator.share) return await navigator.share({ text: `${text} (تقديري من حاسبة مونترا)`, url });
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast.success("نُسخ السعر ورابطه");
  } catch {
    // He closed the sheet.
  }
}

/** Why the cabin is not the one that was asked for. */
function cabinNote(list: LiftPriceList, wish: LiftWish, got: LiftCapacity): string | null {
  return wish.capacity && Number(got) > Number(wish.capacity) ? `كابينة ${arPeople(wish.capacity)} تكفي حتى ${arFloors(list.maxFloors[wish.capacity])}، فاخترنا الأكبر منها.` : null;
}

function optionOf<K extends "doors" | "machine">(list: LiftPriceList, lift: ReturnType<typeof wishedLift>, key: K, value: K extends "doors" ? LiftDoors : LiftMachine, priced: boolean) {
  const selected = lift[key] === value;
  const by = priceChange(list, lift, { [key]: value });
  const tooHigh = value === "GEARED" && lift.floors > list.gearedMaxFloors;
  return { selected, disabled: priced && !selected && by === null, change: !priced ? null : tooHigh ? `حتى ${arFloors(list.gearedMaxFloors)}` : by === null ? "بعرض سعر" : changeAr(by) };
}

/** One of a few, in one line on the dark panel; the chosen one is filled. */
function Segments<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { id: T; title: string; under?: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-lg bg-ink-foreground/10 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "focus-ring min-h-11 min-w-0 flex-1 rounded-md px-1 py-1 text-sm font-semibold transition-colors",
            value === o.id ? "bg-card text-foreground" : "text-ink-foreground/80 hover:bg-ink-foreground/10",
          )}
        >
          {o.title}
          {o.under ? <span className={cn("block text-xs font-medium tabular-nums", value === o.id ? "text-muted-foreground" : "text-ink-foreground/70")}>{o.under}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** A part of the lift as it is now; pressing it moves to the next kind, on the drawing and in the price. */
function Part({ label, value, next, disabled }: { label: string; value: string; next: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={next}
      disabled={disabled}
      aria-label={`${label}: ${value}. غيّر`}
      className="focus-ring group flex min-h-18 flex-col justify-center gap-1 rounded-lg border border-ink-foreground/20 px-2 py-2 text-start transition-colors hover:border-ink-foreground/50 disabled:border-transparent"
    >
      <span className="flex items-center justify-between gap-1 text-xs text-ink-foreground/70">
        {label}
        {disabled ? null : <RefreshCw className="size-3 transition-transform duration-300 group-active:rotate-180" />}
      </span>
      <span key={value} className="calc-reveal block text-sm font-semibold leading-tight">
        {value}
      </span>
    </button>
  );
}

/** How far the price has just moved, said once and gone; several floors on one pull are one move. */
function Moved({ value }: { value: number }) {
  const [move, setMove] = useState({ by: 0, n: 0 });
  const last = useRef(value);
  useEffect(() => {
    if (value === last.current) return;
    const t = window.setTimeout(() => {
      setMove((m) => ({ by: value - last.current, n: m.n + 1 }));
      last.current = value;
    }, 260);
    return () => window.clearTimeout(t);
  }, [value]);
  if (!move.by) return null;
  return (
    <span key={move.n} aria-hidden className="price-moved shrink-0 rounded-full bg-ink-foreground/15 px-2 py-1 text-xs font-semibold tabular-nums text-ink-foreground">
      {move.by > 0 ? "زاد" : "قلّ"} {num(Math.abs(move.by))}
    </span>
  );
}

/** Neighbours share a lift's price: what each flat's part comes to. */
function Flats({ range, floors }: { range: LiftRange; floors: number }) {
  const [each, setEach] = useState(2);
  const flats = each * floors;
  const part = perFlat(range, flats);
  const step = "focus-ring flex size-11 items-center justify-center rounded-md text-ink-foreground transition-colors hover:bg-ink-foreground/10 disabled:opacity-40";
  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink-foreground/15 pt-3">
      <p className="min-w-0 text-sm text-ink-foreground/80">
        نصيب الشقة من {flatsAr(flats)}
        <b className="block font-semibold tabular-nums text-ink-foreground">
          {num(part.low)} إلى {num(part.high)} ج.م
        </b>
      </p>
      <div role="group" aria-label="عدد الشقق في الدور" className="flex shrink-0 items-center">
        <button type="button" className={step} aria-label="شقة زيادة في الدور" disabled={each >= 12} onClick={() => setEach(each + 1)}>
          <Plus className="size-4" />
        </button>
        <span className="min-w-14 text-center text-xs leading-tight text-ink-foreground/80">
          <b className="block text-base font-semibold tabular-nums text-ink-foreground">{each}</b>
          في الدور
        </span>
        <button type="button" className={step} aria-label="شقة أقل في الدور" disabled={each <= 1} onClick={() => setEach(each - 1)}>
          <Minus className="size-4" />
        </button>
      </div>
    </div>
  );
}

function Choices({ title, note, className, children }: { title: string; note?: string | null; className: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-xl border bg-card p-4">
      <legend className="float-start mb-3 w-full text-base font-bold">
        {title}
        {note ? <span className="mt-1 block text-sm font-normal text-muted-foreground">{note}</span> : null}
      </legend>
      <div className={cn("clear-both grid gap-2", className)}>{children}</div>
    </fieldset>
  );
}

/** A kind of a part, pictured, with what choosing it does to the price. */
function Option({
  picture,
  title,
  hint,
  selected,
  disabled,
  change,
  tall,
  onClick,
}: {
  picture: React.ReactNode;
  title: string;
  hint: string;
  selected: boolean;
  disabled?: boolean;
  change: string | null;
  tall?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "focus-ring relative flex rounded-lg border p-3 text-start transition-colors disabled:cursor-not-allowed disabled:bg-muted/40",
        tall ? "flex-col gap-2" : "items-center gap-3",
        selected ? "border-primary bg-primary/5" : "hover:border-border-strong",
      )}
    >
      <span className={cn("shrink-0", disabled && "opacity-40")}>{picture}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs leading-relaxed text-muted-foreground">{hint}</span>
        <span className={cn("mt-1 block text-xs font-semibold tabular-nums", selected ? "text-primary" : disabled ? "text-muted-foreground" : "text-foreground")}>
          {selected ? "اختيارك" : change}
        </span>
      </span>
      {selected ? <Check aria-hidden className={cn("size-4 shrink-0 text-primary", tall && "absolute end-3 top-3")} /> : null}
    </button>
  );
}

/** The three packages side by side, each as it comes, at this height and cabin. */
function Packages({ list, wish, onPick }: { list: LiftPriceList; wish: LiftWish; onPick: (t: LiftTier) => void }) {
  return (
    <fieldset className="rounded-xl border bg-card p-4">
      <legend className="float-start mb-3 w-full text-base font-bold">
        ماذا تشمل كل فئة؟
        <span className="mt-1 block text-sm font-normal text-muted-foreground">بأبوابها وماكينتها المعتادة، لمبناك وكابينتك.</span>
      </legend>
      <ul className="clear-both divide-y">
        {LIFT_TIERS.map((t) => {
          const lift = wishedLift(list, { ...wish, doors: null, machine: null }, t);
          const range = liftEstimate(list, lift);
          return (
            <li key={t}>
              <button
                type="button"
                aria-pressed={wish.tier === t}
                onClick={() => onPick(t)}
                className="focus-ring flex w-full items-center justify-between gap-3 rounded-md py-3 text-start"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {TIER_AR[t].title}
                    {wish.tier === t ? <Check aria-hidden className="size-4 text-primary" /> : null}
                  </span>
                  <span className="block text-xs leading-relaxed text-muted-foreground">
                    {TIER_AR[t].origin}، {specAr(lift)}
                  </span>
                </span>
                <span className="shrink-0 text-end text-sm font-semibold tabular-nums">
                  {range ? (
                    <>
                      {num(range.low)}
                      <span className="block text-xs font-normal text-muted-foreground">إلى {num(range.high)}</span>
                    </>
                  ) : (
                    <span className="text-xs font-normal text-muted-foreground">بعرض سعر</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** A month of maintenance by number of stops, with the visitor's own lift marked. */
function MonthlyTable({ list, floors, tier }: { list: LiftPriceList; floors: number; tier: LiftTier }) {
  const band = maintenanceBandOf(stopsOf(floors));
  // Any height of a band stands for it: 4, 9 and 10 floors are 5, 10 and 11 stops.
  const heights = { upTo5: 4, from6To10: 9, from11: 10 } as const;
  if (!LIFT_TIERS.some((t) => maintenanceEstimate(list, t, 4))) return null;
  return (
    <div className="rounded-xl border bg-card p-4">
      <h2 className="text-base font-bold">سعر عقد الصيانة في الشهر حسب عدد الوقفات</h2>
      <table className="mt-3 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th scope="col" className="py-2 text-start font-medium">الوقفات</th>
            {LIFT_TIERS.map((t) => (
              <th key={t} scope="col" className="px-1 py-2 text-start font-medium">{TIER_AR[t].title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LIFT_MAINTENANCE_BANDS.map((b) => (
            <tr key={b} className={cn("border-b last:border-0", b === band && "bg-primary/5")}>
              <th scope="row" className="py-3 pe-1 text-start font-medium">{BAND_AR[b]}</th>
              {LIFT_TIERS.map((t) => {
                const r = maintenanceEstimate(list, t, heights[b]);
                return (
                  <td key={t} className={cn("px-1 py-3 tabular-nums", b === band && t === tier && "font-bold text-primary")}>
                    {r ? (
                      <>
                        {num(r.low)} <span className="block text-xs font-normal text-muted-foreground">إلى {num(r.high)}</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">بعرض سعر</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted-foreground">بالجنيه المصري. عدد الوقفات هو الأدوار فوق الأرضي، والأرضي معها.</p>
    </div>
  );
}
