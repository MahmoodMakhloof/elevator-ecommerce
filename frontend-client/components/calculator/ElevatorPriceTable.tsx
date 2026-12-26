import Link from "next/link";
import { floorsPath, personsPath } from "@/content/calculator";
import { liftHash } from "@/lib/calculator/link";
import { LIFT_PERSONS, LIFT_TIERS, stopsOf, type LiftCapacity, type LiftTier } from "@/lib/calculator/price";
import { TABLE_FLOORS, cellFor, priceRows, tableCapacities, tableFloors, tableTier, type PriceRow } from "@/lib/calculator/price-table";
import { fetchPriceList } from "@/lib/calculator/server";
import type { LiftBuilding } from "@/lib/calculator/wish";
import { DOORS_AR, MACHINE_AR, TIER_AR, arFloors, arPeople, num, specAr, stopsAr } from "@/lib/calculator/words";

const CALCULATOR = "/elevator-price-calculator";

const th = "px-1 py-3 text-start align-top text-xs font-bold sm:px-2 md:px-3 md:text-sm";
const td = "px-1 py-3 align-top text-sm sm:px-2 md:px-3";
const under = "block font-normal text-muted-foreground";

/** A row's or a column's name, leading to the page about it where there is one. The whole cell is the target. */
function Named({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) return children;
  return (
    <Link href={href} className="focus-ring -my-3 block rounded-sm py-3 text-primary hover:underline">
      {children}
    </Link>
  );
}

/**
 * Lift prices printed in the page's HTML, from the owner's price list: floors × cabin, or cabin × package for one
 * building height (`focusFloors`), or floors × package for one cabin (`focusCapacity`). Pressing a price opens that lift
 * in the calculator. Nothing is typed by hand, so it cannot go stale, and without a priced list there is no table.
 */
export async function ElevatorPriceTable({
  building = "RESIDENTIAL",
  floors = TABLE_FLOORS,
  focusFloors,
  focusCapacity,
  calculatorHere = false,
  headingId = "price-table",
  className = "",
}: {
  building?: LiftBuilding;
  floors?: number[];
  /** Show one building height, cabin × package. */
  focusFloors?: number;
  /** Show one cabin, floors × package. */
  focusCapacity?: LiftCapacity;
  /** The calculator is on this page, so a price is set in it without leaving. */
  calculatorHere?: boolean;
  headingId?: string;
  className?: string;
}) {
  const { list, updatedAt } = await fetchPriceList();
  const rows = priceRows(list, focusFloors ? [focusFloors] : floors);
  const year = new Date().getFullYear();
  const updated = updatedAt ? new Date(updatedAt).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }) : null;

  // The pages about a floor count or a cabin size are about apartment buildings.
  const flats = building === "RESIDENTIAL";
  const toFloors = (f: number) => (flats ? floorsPath(f) : null);
  const toPersons = (c: LiftCapacity) => (flats ? personsPath(LIFT_PERSONS[c]) : null);

  const cell = (key: string | number, row: PriceRow | null) => {
    if (!row) return <td key={key} className={td}><span className="text-muted-foreground">بعرض سعر</span></td>;
    const hash = liftHash({ floors: row.floors, capacity: row.capacity, tier: row.tier, building: flats ? undefined : building });
    return (
      <td key={key} className={td}>
        {/* A plain link: on the calculator's own page the browser tells it that the fragment changed. */}
        <a
          href={calculatorHere ? hash : `${CALCULATOR}${hash}`}
          aria-label={`${arFloors(row.floors)}، ${arPeople(row.capacity)}، ${TIER_AR[row.tier].title}: من ${num(row.low)} إلى ${num(row.high)} جنيه. افتحه في الحاسبة`}
          className="focus-ring -my-3 block whitespace-nowrap rounded-sm py-3 tabular-nums hover:text-primary"
        >
          <span className="block">{num(row.low)}</span>{" "}
          <span className="block text-xs text-muted-foreground md:text-sm">إلى {num(row.high)}</span>
        </a>
      </td>
    );
  };
  const floorsHead = (
    <th scope="col" className={th}>
      الأدوار <span className={under}>فوق الأرضي</span>
    </th>
  );
  const floorsName = (f: number) => (
    <th scope="row" className={`${td} text-start font-medium`}>
      <Named href={toFloors(f)}>{arFloors(f)}</Named>
    </th>
  );
  const cabinName = (c: LiftCapacity) => (
    <Named href={toPersons(c)}>
      {arPeople(c)} <span className={`${under} whitespace-nowrap text-xs`}>{c} كجم</span>
    </Named>
  );
  // Each package comes with its own doors and machine, so its column says them.
  const tierHead = (t: LiftTier) => {
    const { doors, machine } = list.packages[t];
    return (
      <th key={t} scope="col" className={th}>
        {TIER_AR[t].title}{" "}
        <span className={`${under} text-xs`}>
          {DOORS_AR[doors].title}، {MACHINE_AR[machine].title}
        </span>
      </th>
    );
  };

  let title: string;
  let head: React.ReactNode;
  let body: React.ReactNode;
  let basis: string;

  if (focusFloors) {
    if (!rows.length) return null;
    const tiers = LIFT_TIERS.filter((t) => rows.some((r) => r.tier === t));
    title = `أسعار أسانسير ${arFloors(focusFloors)} حسب الحمولة والفئة ${year}`;
    basis = `لمبنى أرضي و${arFloors(focusFloors)} (${stopsAr(stopsOf(focusFloors))})، وتحت كل فئة أبوابها وماكينتها.`;
    head = (
      <tr>
        <th scope="col" className={th}>الحمولة</th>
        {tiers.map(tierHead)}
      </tr>
    );
    body = tableCapacities(rows).map((c) => (
      <tr key={c} className="border-t">
        <th scope="row" className={`${td} text-start font-medium`}>{cabinName(c)}</th>
        {tiers.map((t) => cell(t, cellFor(rows, focusFloors, t, c)))}
      </tr>
    ));
  } else if (focusCapacity) {
    const own = rows.filter((r) => r.capacity === focusCapacity);
    if (!own.length) return null;
    const tiers = LIFT_TIERS.filter((t) => own.some((r) => r.tier === t));
    title = `أسعار أسانسير ${arPeople(focusCapacity)} حسب عدد الأدوار ${year}`;
    basis = `الحمولة ${focusCapacity} كجم، وتحت كل فئة أبوابها وماكينتها.`;
    head = (
      <tr>
        {floorsHead}
        {tiers.map(tierHead)}
      </tr>
    );
    body = tableFloors(own).map((f) => (
      <tr key={f} className="border-t">
        {floorsName(f)}
        {tiers.map((t) => cell(t, cellFor(own, f, t, focusCapacity)))}
      </tr>
    ));
  } else {
    const tier = tableTier(rows);
    if (!tier) return null;
    const own = rows.filter((r) => r.tier === tier);
    const caps = tableCapacities(own).slice(0, 3);
    title = `جدول أسعار الأسانسير حسب عدد الأدوار والحمولة ${year}`;
    basis = `الفئة ${TIER_AR[tier].title} (${TIER_AR[tier].origin})، ${specAr(list.packages[tier])}.`;
    head = (
      <tr>
        {floorsHead}
        {caps.map((c) => (
          <th key={c} scope="col" className={th}>{cabinName(c)}</th>
        ))}
      </tr>
    );
    body = tableFloors(own).map((f) => (
      <tr key={f} className="border-t">
        {floorsName(f)}
        {caps.map((c) => cell(c, cellFor(own, f, tier, c)))}
      </tr>
    ));
  }

  return (
    <section aria-labelledby={headingId} className={`rounded-xl border bg-card p-4 md:p-6 ${className}`}>
      <h2 id={headingId} className="text-lg font-bold md:text-2xl">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">السعر بالجنيه المصري، شامل التوريد والتركيب. {basis} اضغط أي سعر لتفتحه في الحاسبة وتغيّر مواصفاته.</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="bg-muted/50">{head}</thead>
          <tbody>{body}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        أسعار استرشادية من جدول مونترا، دون الأعمال المدنية والترخيص. السعر النهائي تحدده عروض الشركات بعد المعاينة.
        {updated && ` آخر تحديث للجدول: ${updated}.`}
      </p>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
        {calculatorHere ? null : (
          <Link href={CALCULATOR} className="text-primary hover:underline">احسب سعر مبناك</Link>
        )}
        <Link href="/technicians/request?service=installation" className="text-primary hover:underline">
          اطلب عروض شركات التركيب
        </Link>
      </p>
    </section>
  );
}
