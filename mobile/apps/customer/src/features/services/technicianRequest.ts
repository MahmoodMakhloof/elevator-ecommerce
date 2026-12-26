/**
 * Links into the «اطلب فني» request (ServiceJob, POST /service-jobs) with the
 * service pre-selected. Owner decision 2026-12-06: Montra does not install or
 * maintain elevators itself; installation, maintenance, repair and
 * modernization are an open market (technicians and companies send offers,
 * each with its own visit fee and price; the customer deals with them directly).
 * Every former entry to the managed booking (/project/services/new) opens this
 * request instead.
 */

import type { servicesApi } from '@montra/core';

/** Seeded admin-managed category slugs (service_categories) for the managed booking's types. */
export const SERVICE_SLUG_BY_TYPE: Record<string, string> = {
  NEW_INSTALLATION: 'installation',
  MAINTENANCE_CONTRACT: 'maintenance',
  REPAIR: 'repair',
  MODERNIZATION: 'modernization',
};

/** Slugs with a fallback title (`services.request.preset.<slug>`) when the country lacks the category. */
export const PRESET_TITLES: ReadonlySet<string> = new Set(Object.values(SERVICE_SLUG_BY_TYPE));

/** The category slug for a legacy service type (`NEW_INSTALLATION`…), or undefined. */
export function serviceSlugForType(type: unknown): string | undefined {
  return typeof type === 'string' ? SERVICE_SLUG_BY_TYPE[type] : undefined;
}

/** A slug is safe to pass in a URL and to compare (lower-case words joined by hyphens). */
export function cleanServiceSlug(value: unknown): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ? v : undefined;
}

/** The category whose slug matches, if the country offers it. */
export function findCategoryBySlug(list: readonly servicesApi.ServiceCategory[] | null | undefined, slug: string | undefined) {
  if (!slug || !list) return undefined;
  return list.find((c) => c.slug === slug);
}

/** Elevator kinds the request form offers (servicesApi.ElevatorKind). */
export const ELEVATOR_KINDS = ['PASSENGER', 'FREIGHT', 'HOME', 'HOSPITAL', 'ESCALATOR', 'OTHER'] as const;
/** Building types the calculator (and the web's old booking links) send. */
export const BUILDING_TYPES = ['RESIDENTIAL', 'VILLA', 'COMMERCIAL', 'MEDICAL', 'HOSPITAL', 'HOTEL', 'OTHER'] as const;
export type DoorType = 'AUTOMATIC' | 'SEMI_AUTOMATIC';
/** The price calculator's machine and package. */
const MACHINE_TYPES = ['GEARED', 'GEARLESS'] as const;
const TIERS = ['ECONOMY', 'STANDARD', 'PREMIUM'] as const;

export interface TechnicianRequestOptions {
  /** Category slug to pre-select (`installation`, `maintenance`…). */
  service?: string;
  /** A one-line title to prefill (used when no category matches, or to add context). */
  title?: string;
  urgent?: boolean;
  floors?: number;
  /** One of ELEVATOR_KINDS. */
  kind?: string;
  /** One of BUILDING_TYPES. */
  buildingType?: string;
  capacityKg?: number;
  doorType?: DoorType;
  machineType?: (typeof MACHINE_TYPES)[number];
  tier?: (typeof TIERS)[number];
}

function intIn(raw: unknown, min: number, max: number): number | undefined {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v == null || String(v).trim() === '') return undefined;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

function oneOf<T extends string>(raw: unknown, list: readonly T[]): T | undefined {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== 'string') return undefined;
  const up = v.trim().toUpperCase();
  return (list as readonly string[]).includes(up) ? (up as T) : undefined;
}

/** Door codes only (the web also reads the Arabic words of its retired booking links; the app never gets those). */
function doorFrom(raw: unknown): DoorType | undefined {
  return oneOf(raw, ['AUTOMATIC', 'SEMI_AUTOMATIC'] as const);
}

/**
 * Href of the technician request, pre-filled. Same query keys as the web
 * `offerRequestHref` (frontend-client/lib/services/offer-request.ts); unknown or
 * out-of-range values are left out.
 */
export function technicianRequestHref(opts: TechnicianRequestOptions = {}) {
  const params: Record<string, string> = {};
  const service = cleanServiceSlug(opts.service);
  if (service) params.service = service;
  const title = opts.title?.trim();
  if (title) params.title = title.slice(0, 200);
  if (opts.urgent) params.urgent = '1';
  const floors = intIn(opts.floors, 1, 200);
  if (floors !== undefined) params.floors = String(floors);
  const kind = oneOf(opts.kind, ELEVATOR_KINDS);
  if (kind) params.kind = kind;
  const building = oneOf(opts.buildingType, BUILDING_TYPES);
  if (building) params.buildingType = building;
  const capacity = intIn(opts.capacityKg, 100, 5000);
  if (capacity !== undefined) params.capacityKg = String(capacity);
  const door = doorFrom(opts.doorType);
  if (door) params.doorType = door;
  const machine = oneOf(opts.machineType, MACHINE_TYPES);
  if (machine) params.machineType = machine;
  const tier = oneOf(opts.tier, TIERS);
  if (tier) params.tier = tier;
  return { pathname: '/technicians/request' as const, params };
}

export interface TechnicianPrefill {
  service?: string;
  title?: string;
  urgent?: boolean;
  floors?: number;
  kind?: (typeof ELEVATOR_KINDS)[number];
  buildingType?: (typeof BUILDING_TYPES)[number];
  capacityKg?: number;
  doorType?: DoorType;
  machineType?: (typeof MACHINE_TYPES)[number];
  tier?: (typeof TIERS)[number];
}

type RawParams = Record<string, string | string[] | undefined>;

/**
 * Reads what technicianRequestHref (or a web link through +native-intent) put in
 * the route params — the app twin of the web parseOfferPrefill. A building type
 * without a kind picks the matching kind (hospital → HOSPITAL, villa → HOME, else PASSENGER).
 */
export function parseTechnicianPrefill(params: RawParams): TechnicianPrefill {
  const out: TechnicianPrefill = {};
  const service = cleanServiceSlug(typeof params.service === 'string' ? params.service.trim().toLowerCase() : params.service);
  if (service) out.service = service;
  const title = (Array.isArray(params.title) ? params.title[0] : params.title)?.trim();
  if (title) out.title = title.slice(0, 200);
  const urgent = Array.isArray(params.urgent) ? params.urgent[0] : params.urgent;
  if (urgent === '1' || urgent === 'true') out.urgent = true;
  const floors = intIn(params.floors, 1, 200);
  if (floors !== undefined) out.floors = floors;
  const kind = oneOf(params.kind, ELEVATOR_KINDS);
  if (kind) out.kind = kind;
  const building = oneOf(params.buildingType, BUILDING_TYPES);
  if (building) {
    out.buildingType = building;
    if (!out.kind) out.kind = building === 'MEDICAL' || building === 'HOSPITAL' ? 'HOSPITAL' : building === 'VILLA' ? 'HOME' : 'PASSENGER';
  }
  const capacity = intIn(params.capacityKg, 100, 5000);
  if (capacity !== undefined) out.capacityKg = capacity;
  const door = doorFrom(params.doorType);
  if (door) out.doorType = door;
  const machine = oneOf(params.machineType, MACHINE_TYPES);
  if (machine) out.machineType = machine;
  const tier = oneOf(params.tier, TIERS);
  if (tier) out.tier = tier;
  return out;
}

/**
 * The facts the calculator already knows, as i18n parts for the details box
 * (`services.request.prefill.*`); the screen joins them with « · ».
 */
export function prefillDetailParts(p: TechnicianPrefill): Array<{ key: string; params?: Record<string, number> }> {
  const parts: Array<{ key: string; params?: Record<string, number> }> = [];
  if (p.buildingType && p.buildingType !== 'OTHER') {
    parts.push({ key: `services.request.prefill.building.${p.buildingType === 'MEDICAL' ? 'HOSPITAL' : p.buildingType}` });
  }
  if (p.capacityKg) parts.push({ key: 'services.request.prefill.capacity', params: { kg: p.capacityKg } });
  if (p.doorType) parts.push({ key: `services.request.prefill.door.${p.doorType}` });
  if (p.machineType) parts.push({ key: `services.request.prefill.machine.${p.machineType}` });
  if (p.tier) parts.push({ key: `services.request.prefill.tier.${p.tier}` });
  return parts;
}
