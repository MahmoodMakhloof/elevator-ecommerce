/** The calculator's words: one place for its screen, its tables and the titles search engines show. */
import { LIFT_PERSONS, type LiftCapacity, type LiftDoors, type LiftMachine, type LiftMaintenanceBand, type LiftTier } from "./price";
import type { LiftBuilding } from "./wish";

export const BUILDING_AR: Record<LiftBuilding, string> = { RESIDENTIAL: "عمارة", VILLA: "فيلا", COMMERCIAL: "تجاري", HOSPITAL: "مستشفى" };

export const TIER_AR: Record<LiftTier, { title: string; origin: string }> = {
  ECONOMY: { title: "اقتصادي", origin: "مكونات صينية ومحلية" },
  STANDARD: { title: "متوسط", origin: "مكونات تركية" },
  PREMIUM: { title: "فاخر", origin: "مكونات إيطالية وأوروبية" },
};

export const DOORS_AR: Record<LiftDoors, { title: string; hint: string }> = {
  SEMI_AUTOMATIC: { title: "نصف أوتوماتيك", hint: "باب الدور تفتحه بيدك" },
  AUTOMATIC: { title: "أوتوماتيك", hint: "يفتح ويغلق وحده" },
};

export const MACHINE_AR: Record<LiftMachine, { title: string; hint: string }> = {
  GEARED: { title: "جير", hint: "أوفر عند الشراء" },
  GEARLESS: { title: "جيرلس", hint: "أهدأ وأوفر في الكهرباء" },
};

export const BAND_AR: Record<LiftMaintenanceBand, string> = { upTo5: "حتى 5 وقفات", from6To10: "من 6 إلى 10 وقفات", from11: "11 وقفة فأكثر" };

/** «أبواب نصف أوتوماتيك، ماكينة جير»: what a package's price is for. */
export const specAr = (l: { doors: LiftDoors; machine: LiftMachine }) => `أبواب ${DOORS_AR[l.doors].title}، ماكينة ${MACHINE_AR[l.machine].title}`;

/** «دورين», «5 أدوار», «12 دورًا»: floors above the ground floor. */
export function arFloors(n: number): string {
  if (n === 1) return "دور واحد";
  if (n === 2) return "دورين";
  return n <= 10 ? `${n} أدوار` : `${n} دورًا`;
}
/** The counted word alone, beside a number shown large. */
export const floorsWord = (n: number) => (n === 1 || n > 10 ? "دور" : n === 2 ? "دورين" : "أدوار");
export const stopsAr = (n: number) => (n === 2 ? "وقفتان" : n <= 10 ? `${n} وقفات` : `${n} وقفة`);
export const flatsAr = (n: number) => (n === 1 ? "شقة واحدة" : n === 2 ? "شقتين" : n <= 10 ? `${n} شقق` : `${n} شقة`);
/** «4 أفراد», «13 فردًا»: the word people search with. */
export const arPeople = (c: LiftCapacity) => (LIFT_PERSONS[c] <= 10 ? `${LIFT_PERSONS[c]} أفراد` : `${LIFT_PERSONS[c]} فردًا`);

export const num = (n: number) => n.toLocaleString("en-US");
