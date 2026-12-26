import Link from "next/link";
import { floorsPath, personsPath } from "@/content/calculator";
import { fetchPriceTable } from "@/lib/calculator/server";
import {
  TABLE_FLOORS,
  arFloors,
  cellFor,
  tableCapacities,
  tableFloors,
  tableTier,
} from "@/lib/calculator/price-table";
import {
  CAPACITY_PERSONS,
  TIERS,
  TIER_LABELS,
  type CalculatorBuildingType,
  type Capacity,
  type PriceTableRow,
} from "@/lib/calculator/types";

const n = (v: number) => v.toLocaleString("en-US");
/** «4 أفراد», «13 فردًا»: the word people search with. */
const arPeople = (p: number) => (p <= 10 ? `${p} أفراد` : `${p} فردًا`);

function Range({ cell }: { cell: PriceTableRow | null }) {
  if (!cell) return <span className="text-muted-foreground">بعروض الأسعار</span>;
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="block">{n(cell.low)}</span>{" "}
      <span className="block text-xs text-muted-foreground md:text-sm">إلى {n(cell.high)}</span>
    </span>
  );
}

/** A row's or a column's name, leading to the page about it where there is one. The whole cell is the target. */
function Named({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) return children;
  return (
    <Link href={href} className="focus-ring -my-3 block rounded-sm py-3 text-primary hover:underline">
      {children}
    </Link>
  );
}

const th = "px-1 py-3 text-start align-top text-xs font-bold sm:px-2 md:px-3 md:text-sm";
const td = "px-1 py-3 align-top text-sm sm:px-2 md:px-3";

/**
 * Elevator prices printed in the page's HTML, straight from the admin's rate
 * card: floors × capacity, or capacity × tier for one building height
 * (`focusFloors`), or floors × tier for one capacity (`focusCapacity`).
 * Nothing is typed by hand, so it cannot go stale, and it disappears when the
 * card is not priced.
 */
export async function ElevatorPriceTable({
  buildingType = "RESIDENTIAL",
  floors = TABLE_FLOORS,
  focusFloors,
  focusCapacity,
  headingId = "price-table",
  className = "",
}: {
  buildingType?: CalculatorBuildingType;
  floors?: number[];
  /** Show one building height, capacity × tier. */
  focusFloors?: number;
  /** Show one capacity, floors × tier. */
  focusCapacity?: Capacity;
  headingId?: string;
  className?: string;
}) {
  const table = await fetchPriceTable(buildingType, focusFloors ? [focusFloors] : floors);
  if (!table) return null;
  const { rows } = table;
  const year = new Date().getFullYear();
  const updated = table.updatedAt
    ? new Date(table.updatedAt).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" })
    : null;

  // The pages about a floor count or a cabin size are about apartment buildings.
  const flats = buildingType === "RESIDENTIAL";
  const toFloors = (f: number) => (flats ? floorsPath(f) : null);
  const toPersons = (c: Capacity) => (flats ? personsPath(CAPACITY_PERSONS[c]) : null);

  let title: string;
  let head: React.ReactNode;
  let body: React.ReactNode;
  let basis: string;

  if (focusFloors) {
    const tiers = TIERS.filter((t) => rows.some((r) => r.tier === t));
    title = `أسعار أسانسير ${arFloors(focusFloors)} حسب الحمولة والفئة ${year}`;
    basis = `أرضي و${arFloors(focusFloors)} (${rows[0].stops} وقفات).`;
    head = (
      <tr>
        <th scope="col" className={th}>الحمولة</th>
        {tiers.map((t) => (
          <th key={t} scope="col" className={th}>{TIER_LABELS[t].title}</th>
        ))}
      </tr>
    );
    body = tableCapacities(rows).map((c) => (
      <tr key={c} className="border-t">
        <th scope="row" className={`${td} text-start font-medium`}>
          <Named href={toPersons(c)}>
            {arPeople(CAPACITY_PERSONS[c])}{" "}
            <span className="block text-xs font-normal text-muted-foreground">{c} كجم</span>
          </Named>
        </th>
        {tiers.map((t) => (
          <td key={t} className={td}><Range cell={cellFor(rows, focusFloors, t, c)} /></td>
        ))}
      </tr>
    ));
  } else if (focusCapacity) {
    const own = rows.filter((r) => r.capacity === `${focusCapacity}`);
    if (!own.length) return null;
    const tiers = TIERS.filter((t) => own.some((r) => r.tier === t));
    title = `أسعار أسانسير ${arPeople(CAPACITY_PERSONS[focusCapacity])} حسب عدد الأدوار ${year}`;
    basis = `الحمولة ${focusCapacity} كجم.`;
    head = (
      <tr>
        <th scope="col" className={th}>
          الأدوار{" "}
          <span className="block font-normal text-muted-foreground">فوق الأرضي</span>
        </th>
        {tiers.map((t) => (
          <th key={t} scope="col" className={th}>{TIER_LABELS[t].title}</th>
        ))}
      </tr>
    );
    body = tableFloors(own).map((f) => (
      <tr key={f} className="border-t">
        <th scope="row" className={`${td} text-start font-medium`}>
          <Named href={toFloors(f)}>{arFloors(f)}</Named>
        </th>
        {tiers.map((t) => (
          <td key={t} className={td}><Range cell={cellFor(own, f, t, focusCapacity)} /></td>
        ))}
      </tr>
    ));
  } else {
    const tier = tableTier(rows);
    if (!tier) return null;
    const own = rows.filter((r) => r.tier === tier);
    const caps = tableCapacities(own, tier).slice(0, 3);
    title = `جدول أسعار الأسانسير حسب عدد الأدوار والحمولة ${year}`;
    basis = `الفئة ${TIER_LABELS[tier].title} (${TIER_LABELS[tier].hint}).`;
    head = (
      <tr>
        <th scope="col" className={th}>
          الأدوار{" "}
          <span className="block font-normal text-muted-foreground">فوق الأرضي</span>
        </th>
        {caps.map((c) => (
          <th key={c} scope="col" className={th}>
            <Named href={toPersons(c)}>
              {arPeople(CAPACITY_PERSONS[c])}{" "}
              <span className="block font-normal text-muted-foreground">{c} كجم</span>
            </Named>
          </th>
        ))}
      </tr>
    );
    body = tableFloors(own).map((f) => (
      <tr key={f} className="border-t">
        <th scope="row" className={`${td} text-start font-medium`}>
          <Named href={toFloors(f)}>{arFloors(f)}</Named>
        </th>
        {caps.map((c) => (
          <td key={c} className={td}><Range cell={cellFor(own, f, tier, c)} /></td>
        ))}
      </tr>
    ));
  }

  // Said only when every cell is priced on the same door and machine.
  const same = rows.every((r) => r.doorType === rows[0].doorType && r.machineType === rows[0].machineType);
  const spec = same
    ? ` ${rows[0].doorType === "AUTOMATIC" ? "أبواب أوتوماتيك" : "أبواب نصف أوتوماتيك"} و${rows[0].machineType === "GEARLESS" ? "ماكينة جيرلس" : "ماكينة جير"}.`
    : "";

  return (
    <section aria-labelledby={headingId} className={`rounded-xl border bg-card p-4 md:p-6 ${className}`}>
      <h2 id={headingId} className="text-lg font-bold md:text-2xl">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        السعر بالجنيه المصري، شامل التوريد والتركيب. {basis}{spec}
      </p>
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
        <Link href="/elevator-price-calculator" className="text-primary hover:underline">احسب سعر مبناك</Link>
        <Link href="/technicians/request?service=installation" className="text-primary hover:underline">
          اطلب عروض شركات التركيب
        </Link>
      </p>
    </section>
  );
}
