import type { ServiceType } from "./types";

/**
 * Installation, maintenance, repair and modernization are an open market
 * (owner decision, 2026-12-06): the customer posts one request, verified
 * technicians and companies answer with offers (each states its own visit
 * fee and price), and the customer deals with them directly. Montra takes
 * no money and does not do the work.
 *
 * Every «book a survey» entry now opens the technician request
 * (`/technicians/request`, backend `service-jobs`) with the matching
 * service category pre-selected by slug. The slugs are the seeded
 * `service_categories` rows (backend/prisma/migrations/20261201160000_service_providers).
 *
 * Pure: no React, no fetch — shared by the home sections, the service
 * pages, the calculator, the `/services/book` redirect and the request form.
 */

export const OFFER_REQUEST_PATH = "/technicians/request";

export const OFFER_SERVICES = ["installation", "maintenance", "repair", "modernization"] as const;
export type OfferService = (typeof OFFER_SERVICES)[number];

/** The old managed-booking types, mapped to the category slug that does the same job. */
export const SERVICE_TYPE_SLUG: Record<ServiceType, OfferService> = {
  NEW_INSTALLATION: "installation",
  MAINTENANCE_CONTRACT: "maintenance",
  REPAIR: "repair",
  MODERNIZATION: "modernization",
};

export type OfferDoorType = "AUTOMATIC" | "SEMI_AUTOMATIC";
/** The calculator's machine and package. */
const MACHINE_TYPES = ["GEARED", "GEARLESS"] as const;
const TIERS = ["ECONOMY", "STANDARD", "PREMIUM"] as const;

/** Elevator kinds the request form offers (app/technicians/_lib/labels.ts ELEVATOR_LABEL). */
const ELEVATOR_KINDS = ["PASSENGER", "FREIGHT", "HOME", "HOSPITAL", "ESCALATOR", "OTHER"] as const;
/** Building types the calculator and the old booking wizard send. */
const BUILDING_TYPES = ["RESIDENTIAL", "VILLA", "COMMERCIAL", "MEDICAL", "HOSPITAL", "HOTEL", "OTHER"] as const;

export interface OfferPrefill {
  service?: OfferService;
  urgent?: boolean;
  floors?: number;
  /** One of the request form's elevator kinds. */
  elevatorType?: string;
  buildingType?: string;
  capacityKg?: number;
  doorType?: OfferDoorType;
  machineType?: (typeof MACHINE_TYPES)[number];
  tier?: (typeof TIERS)[number];
  /** Free text, only when a caller has a better line than the default. */
  title?: string;
}

const isService = (v: unknown): v is OfferService => typeof v === "string" && (OFFER_SERVICES as readonly string[]).includes(v);

function intIn(raw: string | null | undefined, min: number, max: number): number | undefined {
  if (raw == null || raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

/** Codes, plus the Arabic words the old booking links carried. */
function doorFrom(raw: string | null | undefined): OfferDoorType | undefined {
  const v = raw?.trim();
  if (!v) return undefined;
  if (v === "AUTOMATIC" || v === "أوتوماتيك") return "AUTOMATIC";
  if (v === "SEMI_AUTOMATIC" || v === "نصف أوتوماتيك") return "SEMI_AUTOMATIC";
  return undefined;
}

/** Link to the technician/company offers request, pre-filled. Unknown or empty values are left out. */
export function offerRequestHref(service?: OfferService, extra: Omit<OfferPrefill, "service"> = {}): string {
  const p = new URLSearchParams();
  if (service && isService(service)) p.set("service", service);
  if (extra.urgent) p.set("urgent", "1");
  if (extra.floors != null && intIn(String(extra.floors), 1, 200) !== undefined) p.set("floors", String(extra.floors));
  if (extra.elevatorType && (ELEVATOR_KINDS as readonly string[]).includes(extra.elevatorType)) p.set("kind", extra.elevatorType);
  if (extra.buildingType && (BUILDING_TYPES as readonly string[]).includes(extra.buildingType)) p.set("buildingType", extra.buildingType);
  if (extra.capacityKg != null && intIn(String(extra.capacityKg), 100, 5000) !== undefined) p.set("capacityKg", String(extra.capacityKg));
  if (extra.doorType) p.set("doorType", extra.doorType);
  if (extra.machineType) p.set("machineType", extra.machineType);
  if (extra.tier) p.set("tier", extra.tier);
  const title = extra.title?.trim();
  if (title) p.set("title", title.slice(0, 200));
  const qs = p.toString();
  return qs ? `${OFFER_REQUEST_PATH}?${qs}` : OFFER_REQUEST_PATH;
}

interface ParamsLike {
  get(key: string): string | null;
}

/** Reads what `offerRequestHref` (or an old `/services/book` link) put in the query; anything out of range is ignored. */
export function parseOfferPrefill(params: ParamsLike): OfferPrefill {
  const out: OfferPrefill = {};
  const service = params.get("service")?.trim().toLowerCase();
  if (isService(service)) out.service = service;
  else {
    const legacy = params.get("type")?.trim().toUpperCase() as ServiceType | undefined;
    if (legacy && legacy in SERVICE_TYPE_SLUG) out.service = SERVICE_TYPE_SLUG[legacy];
  }
  const urgent = params.get("urgent");
  if (urgent === "1" || urgent === "true") out.urgent = true;
  const floors = intIn(params.get("floors"), 1, 200);
  if (floors !== undefined) out.floors = floors;
  const kind = params.get("kind")?.trim().toUpperCase();
  if (kind && (ELEVATOR_KINDS as readonly string[]).includes(kind)) out.elevatorType = kind;
  const building = params.get("buildingType")?.trim().toUpperCase();
  if (building && (BUILDING_TYPES as readonly string[]).includes(building)) {
    out.buildingType = building;
    if (!out.elevatorType) out.elevatorType = building === "MEDICAL" || building === "HOSPITAL" ? "HOSPITAL" : building === "VILLA" ? "HOME" : "PASSENGER";
  }
  const capacity = intIn(params.get("capacityKg"), 100, 5000);
  if (capacity !== undefined) out.capacityKg = capacity;
  const door = doorFrom(params.get("doorType"));
  if (door) out.doorType = door;
  const machine = MACHINE_TYPES.find((m) => m === params.get("machineType"));
  if (machine) out.machineType = machine;
  const tier = TIERS.find((t) => t === params.get("tier"));
  if (tier) out.tier = tier;
  const title = params.get("title")?.trim();
  if (title) out.title = title.slice(0, 200);
  return out;
}

/**
 * `/services/book?…` (the retired paid-survey wizard) → the offers request,
 * keeping what the old link carried (type → service, building, floors,
 * capacity, door). Other keys are dropped: the request form does not read them.
 */
export function legacyBookingRedirect(params: ParamsLike): string {
  const { service, ...rest } = parseOfferPrefill(params);
  return offerRequestHref(service, rest);
}

type Pick2 = (ar: string, en: string) => string;

/**
 * The one-line title the form starts with. A repair is left empty when its
 * category was found: the customer should describe the fault in their own
 * words. Without a matching category the title says what the job is, so the
 * request still reads right to providers.
 */
export function prefillTitle(p: OfferPrefill, L: Pick2, categoryFound: boolean): string {
  if (p.title) return p.title;
  switch (p.service) {
    case "installation":
      return L("تركيب مصعد جديد", "New elevator installation");
    case "maintenance":
      return L("عقد صيانة دورية لمصعد", "A periodic maintenance contract for an elevator");
    case "modernization":
      return L("تحديث مصعد قائم", "Modernizing an existing elevator");
    case "repair":
      return categoryFound ? "" : L("إصلاح عطل في المصعد", "Repairing an elevator fault");
    default:
      return "";
  }
}

const BUILDING_LABEL: Record<string, [string, string]> = {
  RESIDENTIAL: ["مبنى سكني", "Residential building"],
  VILLA: ["فيلا", "Villa"],
  COMMERCIAL: ["مبنى تجاري", "Commercial building"],
  MEDICAL: ["مستشفى أو مبنى طبي", "Hospital or medical building"],
  HOSPITAL: ["مستشفى أو مبنى طبي", "Hospital or medical building"],
  HOTEL: ["فندق", "Hotel"],
};

const TIER_LABEL: Record<(typeof TIERS)[number], [string, string]> = {
  ECONOMY: ["الفئة الاقتصادية (مكونات صينية ومحلية)", "Economy package (Chinese and local parts)"],
  STANDARD: ["الفئة المتوسطة (مكونات تركية)", "Standard package (Turkish parts)"],
  PREMIUM: ["الفئة الفاخرة (مكونات إيطالية وأوروبية)", "Premium package (Italian and European parts)"],
};

/** The facts the calculator already knows, as one line for the details box ("" when there are none). */
export function prefillDetails(p: OfferPrefill, L: Pick2): string {
  const parts: string[] = [];
  const b = p.buildingType ? BUILDING_LABEL[p.buildingType] : undefined;
  if (b) parts.push(L(b[0], b[1]));
  if (p.capacityKg) parts.push(L(`الحمولة ${p.capacityKg} كجم`, `Capacity ${p.capacityKg} kg`));
  if (p.doorType === "AUTOMATIC") parts.push(L("باب أوتوماتيك", "Automatic door"));
  if (p.doorType === "SEMI_AUTOMATIC") parts.push(L("باب نصف أوتوماتيك", "Semi-automatic door"));
  if (p.machineType === "GEARED") parts.push(L("ماكينة جير", "Geared machine"));
  if (p.machineType === "GEARLESS") parts.push(L("ماكينة جيرلس", "Gearless machine"));
  if (p.tier) parts.push(L(...TIER_LABEL[p.tier]));
  return parts.join(" · ");
}
