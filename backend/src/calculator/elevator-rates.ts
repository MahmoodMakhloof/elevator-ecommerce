/**
 * The price list of the elevator price calculator, as the owner keeps it: for each package (economy, standard, premium)
 * the installed price of a five-floor building by cabin size, what a floor more adds, and a month of maintenance; then
 * what automatic doors and a gearless machine add. The arithmetic is packages/elevator-price (./price.ts), the same on
 * the admin's screen, the site and the app.
 *
 * Stored as one JSON `system_settings` row (`elevator_calculator_rates`), written through PATCH /admin/settings. This
 * file decides what a valid list is and whether it is complete enough to publish.
 *
 * Nothing here ships a price: every amount defaults to null, and what the list does not price is not offered; with no
 * price at all the calculator is off and the page asks for a quotation instead.
 *
 * An older card is read into a price list (./version2-rates.ts) and kept verbatim under `legacy` when a new one is saved.
 */
import {
  LIFT_CAPACITIES,
  LIFT_MAINTENANCE_BANDS,
  LIFT_TIERS,
  MAX_LIFT_FLOORS,
  emptyPriceList,
  type LiftAmount,
  type LiftDoors,
  type LiftMachine,
  type LiftPackage,
  type LiftPriceList,
  type LiftTier,
} from "./price";
import { priceListFromVersion2 } from "./version2-rates";

export const ELEVATOR_RATES_KEY = "elevator_calculator_rates";

export interface ElevatorRateCard extends LiftPriceList {
  version: 3;
  /** The card this list replaced, kept verbatim; never served. */
  legacy?: Record<string, unknown>;
}

const MAX_AMOUNT = 1_000_000_000;
const MAX_LEGACY_BYTES = 50_000;

const TIER_AR: Record<LiftTier, string> = { ECONOMY: "الاقتصادية", STANDARD: "المتوسطة", PREMIUM: "الفاخرة" };

/** The list an owner starts from. */
export const emptyElevatorRateCard = (): ElevatorRateCard => ({ version: 3, ...emptyPriceList() });

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const blank = (v: unknown) => v === null || v === undefined || v === "";
const numberOf = (raw: unknown) => (typeof raw === "string" ? Number(raw.trim()) : raw);

function amount(raw: unknown, where: string): LiftAmount {
  if (blank(raw)) return null;
  const n = numberOf(raw);
  if (typeof n !== "number" || !Number.isFinite(n)) throw new Error(`${where}: اكتب رقمًا`);
  if (n < 0) throw new Error(`${where}: لا يمكن أن يكون بالسالب`);
  if (n > MAX_AMOUNT) throw new Error(`${where}: الرقم كبير جدًا`);
  return Math.round(n * 100) / 100;
}

/** A price: zero means the same as leaving it blank. */
const price = (raw: unknown, where: string): LiftAmount => amount(raw, where) || null;

function oneOf<T extends string>(raw: unknown, allowed: readonly T[], fallback: T, where: string): T {
  if (blank(raw)) return fallback;
  if (typeof raw === "string" && (allowed as readonly string[]).includes(raw)) return raw as T;
  throw new Error(`${where}: قيمة غير معروفة`);
}

function spreadOf(raw: unknown): number {
  if (blank(raw)) return emptyPriceList().spreadPercent;
  const n = numberOf(raw);
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 50) throw new Error("نسبة مدى السعر: من 0 إلى 50");
  return n;
}

function packageOf(raw: unknown, tier: LiftTier): LiftPackage {
  const own = emptyPriceList().packages[tier];
  if (!isObject(raw)) return own;
  const name = `الفئة ${TIER_AR[tier]}`;
  const prices = isObject(raw.prices) ? raw.prices : {};
  const maintenance = isObject(raw.maintenance) ? raw.maintenance : {};
  return {
    doors: oneOf<LiftDoors>(raw.doors, ["SEMI_AUTOMATIC", "AUTOMATIC"], own.doors, `${name} — الأبواب`),
    machine: oneOf<LiftMachine>(raw.machine, ["GEARED", "GEARLESS"], own.machine, `${name} — الماكينة`),
    prices: Object.fromEntries(LIFT_CAPACITIES.map((c) => [c, price(prices[c], `${name} — سعر ${c} كجم`)])) as LiftPackage["prices"],
    perFloor: amount(raw.perFloor, `${name} — سعر الدور الزيادة`),
    maintenance: Object.fromEntries(LIFT_MAINTENANCE_BANDS.map((b) => [b, price(maintenance[b], `${name} — الصيانة الشهرية`)])) as LiftPackage["maintenance"],
  };
}

/** The tallest building something is offered for. */
function heightOf(raw: unknown, fallback: number, where: string): number {
  if (blank(raw)) return fallback;
  const n = numberOf(raw);
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_LIFT_FLOORS) throw new Error(`${where}: من 1 إلى ${MAX_LIFT_FLOORS} دورًا`);
  return n;
}

function maxFloorsOf(raw: unknown): ElevatorRateCard["maxFloors"] {
  const src = isObject(raw) ? raw : {};
  return Object.fromEntries(LIFT_CAPACITIES.map((c) => [c, heightOf(src[c], emptyPriceList().maxFloors[c], `أعلى مبنى لحمولة ${c} كجم`)])) as ElevatorRateCard["maxFloors"];
}

const legacyOf = (raw: unknown): Record<string, unknown> | undefined =>
  isObject(raw) && JSON.stringify(raw).length <= MAX_LEGACY_BYTES ? raw : undefined;

/**
 * A clean price list from untrusted input. Unknown keys are dropped; a bad value throws with an Arabic message the
 * admin's screen shows as it is. A card of an earlier version is read into a list and kept under `legacy`.
 */
export function normalizeElevatorRateCard(input: unknown): ElevatorRateCard {
  if (!isObject(input)) throw new Error("جدول أسعار الحاسبة يجب أن يكون كائن JSON");
  const current = isObject(input.packages);
  const src = current ? input : Array.isArray(input.items) ? priceListFromVersion2(input) : { packages: input.tiers, spreadPercent: input.spreadPercent };
  const packages = isObject(src.packages) ? src.packages : {};
  const doors = isObject(src.automaticDoors) ? src.automaticDoors : {};
  const legacy = legacyOf(current ? input.legacy : input);
  return {
    version: 3,
    packages: Object.fromEntries(LIFT_TIERS.map((t) => [t, packageOf(packages[t], t)])) as ElevatorRateCard["packages"],
    automaticDoors: { cabin: amount(doors.cabin, "الباب الداخلي الأوتوماتيك"), perStop: amount(doors.perStop, "باب الدور الأوتوماتيك") },
    gearless: amount(src.gearless, "ماكينة الجيرلس"),
    maxFloors: maxFloorsOf(src.maxFloors),
    gearedMaxFloors: heightOf(src.gearedMaxFloors, emptyPriceList().gearedMaxFloors, "أعلى مبنى لماكينة الجير"),
    spreadPercent: spreadOf(src.spreadPercent),
    ...(legacy ? { legacy } : {}),
  };
}

export interface RateCardStatus {
  /** At least one package and cabin has a price. */
  elevatorEnabled: boolean;
  /** At least one maintenance price is written. */
  maintenanceEnabled: boolean;
}

export function rateCardStatus(card: LiftPriceList): RateCardStatus {
  const packages = LIFT_TIERS.map((t) => card.packages[t]);
  return {
    elevatorEnabled: packages.some((p) => LIFT_CAPACITIES.some((c) => p.prices[c] !== null)),
    maintenanceEnabled: packages.some((p) => LIFT_MAINTENANCE_BANDS.some((b) => p.maintenance[b] !== null)),
  };
}

/**
 * Validates the owner's `elevator_calculator_rates` before it is stored and returns the JSON to keep ("" clears the
 * setting). `stored` is what it replaces: an earlier version's card stays under `legacy`, so no number of his is lost.
 * Throws a plain Error with an Arabic message.
 */
export function validateElevatorRatesValue(value: string, stored?: string | null): string {
  const trimmed = (value ?? "").trim();
  if (trimmed === "" || trimmed === "{}" || trimmed === "null") return "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("جدول أسعار الحاسبة يجب أن يُرسل كـ JSON صالح");
  }
  const card = normalizeElevatorRateCard(parsed);
  const legacy = card.legacy ?? parseStoredElevatorRates(stored)?.legacy;
  return JSON.stringify(legacy ? { ...card, legacy } : card);
}

/** Lenient read of a stored value: anything unreadable counts as "no list". */
export function parseStoredElevatorRates(raw: string | null | undefined): ElevatorRateCard | null {
  if (!raw || !raw.trim()) return null;
  try {
    return normalizeElevatorRateCard(JSON.parse(raw));
  } catch {
    return null;
  }
}
