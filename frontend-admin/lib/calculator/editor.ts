/**
 * The lift price list as the owner edits it (components/lift-prices). The arithmetic and the checks are the shared
 * ./price.ts; here: reading what is stored, the words, and a list to start from.
 */
import {
  LIFT_CAPACITIES,
  LIFT_MAINTENANCE_BANDS,
  LIFT_PERSONS,
  LIFT_TIERS,
  priceListOf,
  type LiftAmount,
  type LiftCapacity,
  type LiftDoors,
  type LiftMachine,
  type LiftMaintenanceBand,
  type LiftPriceList,
  type LiftTier,
  type LiftWarning,
} from "./price";

export const LIFT_PRICES_KEY = "elevator_calculator_rates";

export const TIER_AR: Record<LiftTier, { title: string; origin: string }> = {
  ECONOMY: { title: "اقتصادي", origin: "صيني ومحلي" },
  STANDARD: { title: "متوسط", origin: "تركي" },
  PREMIUM: { title: "فاخر", origin: "إيطالي وأوروبي" },
};
export const DOORS_AR: Record<LiftDoors, string> = { SEMI_AUTOMATIC: "نصف أوتوماتيك", AUTOMATIC: "أوتوماتيك" };
export const MACHINE_AR: Record<LiftMachine, string> = { GEARED: "جير", GEARLESS: "جيرلس" };
export const BAND_AR: Record<LiftMaintenanceBand, string> = { upTo5: "حتى 5 وقفات", from6To10: "من 6 إلى 10", from11: "11 وقفة فأكثر" };
export const persons = (c: LiftCapacity) => (LIFT_PERSONS[c] <= 10 ? `${LIFT_PERSONS[c]} أفراد` : `${LIFT_PERSONS[c]} فردًا`);
export const floorsAr = (n: number) => (n === 1 ? "دور واحد" : n === 2 ? "دورين" : n <= 10 ? `${n} أدوار` : `${n} دورًا`);
export const egp = (n: number) => `${Math.round(n).toLocaleString("en-US")} ج.م`;

/** A stored value of this version, or null for an older card (the server reads those into a list). */
export function storedList(json: string | null | undefined): LiftPriceList | null {
  try {
    const raw = JSON.parse(json || "null") as (LiftPriceList & { version?: number }) | null;
    return raw && raw.version === 3 && raw.packages ? priceListOf(raw) : null;
  } catch {
    return null;
  }
}

/**
 * A list to start from, December 2026: worked out from published prices of the parts, the installation and whole lifts in
 * Egypt. A proposal on the owner's screen: nothing of it is shown to a customer until he saves it.
 */
export const SUGGESTED_AT = "ديسمبر 2026";
export const SUGGESTED: LiftPriceList = {
  packages: {
    ECONOMY: {
      doors: "SEMI_AUTOMATIC",
      machine: "GEARED",
      prices: { "320": 380_000, "450": 410_000, "630": 445_000, "1000": 560_000 },
      perFloor: 24_000,
      maintenance: { upTo5: 800, from6To10: 1_000, from11: 1_500 },
    },
    STANDARD: {
      doors: "SEMI_AUTOMATIC",
      machine: "GEARED",
      prices: { "320": 490_000, "450": 530_000, "630": 570_000, "1000": 720_000 },
      perFloor: 32_000,
      maintenance: { upTo5: 1_000, from6To10: 1_400, from11: 2_000 },
    },
    PREMIUM: {
      doors: "AUTOMATIC",
      machine: "GEARLESS",
      prices: { "320": 900_000, "450": 950_000, "630": 1_010_000, "1000": 1_200_000 },
      perFloor: 65_000,
      maintenance: { upTo5: 1_500, from6To10: 2_200, from11: 3_000 },
    },
  },
  automaticDoors: { cabin: 55_000, perStop: 20_000 },
  gearless: 70_000,
  maxFloors: { "320": 6, "450": 10, "630": 20, "1000": 20 },
  gearedMaxFloors: 15,
  spreadPercent: 10,
};

/** A warning in the owner's words. */
export function warningAr(w: LiftWarning): string {
  switch (w.kind) {
    case "BIGGER_IS_CHEAPER":
      return `${TIER_AR[w.tier].title}: سعر ${persons(w.capacity)} لا يزيد على سعر ${persons(w.than)}.`;
    case "BETTER_IS_CHEAPER":
      return `${persons(w.capacity)}: الفئة «${TIER_AR[w.tier].title}» لا تزيد على «${TIER_AR[w.than].title}».`;
    case "NO_FLOOR_PRICE":
      return `${TIER_AR[w.tier].title}: لم تكتب سعر الدور الزيادة، فلن يظهر سعر إلا لعمارة 5 أدوار.`;
    case "FEW_FLOORS_FREE":
      return `${TIER_AR[w.tier].title}: سعر الدور كبير، فيصل سعر المبنى الصغير إلى صفر.`;
    case "NO_DOORS_PRICE":
      return "لم تكتب فرق الأبواب الأوتوماتيك، فلن يختار العميل أبوابًا غير أبواب الفئة.";
    case "NO_MACHINE_PRICE":
      return "لم تكتب فرق ماكينة الجيرلس، فلن يختار العميل ماكينة غير ماكينة الفئة.";
  }
}

/** Figures stay in the titles search engines show for this long after a review (frontend-client/lib/calculator/headline.ts). */
export const REVIEWED_WITHIN_DAYS = 60;
export const daysSince = (iso: string | null, now = Date.now()): number | null => (iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000)) : null);

export const daysAgoAr = (n: number) => (n === 0 ? "اليوم" : n === 1 ? "أمس" : n === 2 ? "قبل يومين" : `قبل ${n} ${n <= 10 ? "أيام" : "يومًا"}`);

/** The number in a money field: Arabic digits, separators and spaces are fine. */
export function amountOf(text: string): LiftAmount {
  const digits = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[^\d]/g, "").slice(0, 9);
  return digits ? Number(digits) : null;
}

export { LIFT_CAPACITIES, LIFT_MAINTENANCE_BANDS, LIFT_TIERS };
