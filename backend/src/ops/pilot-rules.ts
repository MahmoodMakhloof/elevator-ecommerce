/**
 * Pilot scope (docs/PILOT.md): which sections are open and where. Pure rules,
 * shared by the guard on the create endpoints, the public config and the tests.
 *
 *  - `pilot.hiddenSections`: JSON array of section keys hidden everywhere
 *    (web nav/home/sitemap, the apps) and refused on their create endpoints.
 *    Empty = every section open (the default: nothing changes until the owner
 *    sets it).
 *  - `pilot.regions`: JSON object { countryCode: regionId[] }. Empty object =
 *    open everywhere. Otherwise a country that is not listed is outside the
 *    pilot; a listed country with an empty list is open in all its regions; a
 *    listed country with ids is open in those regions only.
 */
export const PILOT_SECTIONS = ['market', 'store', 'technicians', 'tenders', 'used', 'projects', 'studio'] as const;
export type PilotSection = (typeof PILOT_SECTIONS)[number];

export const PILOT_SETTING_KEYS = {
  hiddenSections: 'pilot.hiddenSections',
  regions: 'pilot.regions',
} as const;

export interface PilotScope {
  hiddenSections: PilotSection[];
  regions: Record<string, string[]>;
}

export const OPEN_SCOPE: PilotScope = { hiddenSections: [], regions: {} };

function parseJson(raw: string | null | undefined): unknown {
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Unknown keys are dropped; a broken value means «nothing hidden» (fail open, never lock the site). */
export function parseHiddenSections(raw: string | null | undefined): PilotSection[] {
  const v = parseJson(raw);
  if (!Array.isArray(v)) return [];
  const out = new Set<PilotSection>();
  for (const s of v) {
    const k = String(s ?? '').trim().toLowerCase();
    if ((PILOT_SECTIONS as readonly string[]).includes(k)) out.add(k as PilotSection);
  }
  return [...out];
}

/** Country codes upper-cased; region ids kept as strings; a broken value means «open everywhere». */
export function parseRegions(raw: string | null | undefined): Record<string, string[]> {
  const v = parseJson(raw);
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string[]> = {};
  for (const [cc, ids] of Object.entries(v as Record<string, unknown>)) {
    const code = cc.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) continue;
    out[code] = Array.isArray(ids) ? [...new Set(ids.map((x) => String(x ?? '').trim()).filter(Boolean))] : [];
  }
  return out;
}

export function parsePilotScope(values: Record<string, string | null | undefined>): PilotScope {
  return {
    hiddenSections: parseHiddenSections(values[PILOT_SETTING_KEYS.hiddenSections]),
    regions: parseRegions(values[PILOT_SETTING_KEYS.regions]),
  };
}

export function isSectionOpen(scope: PilotScope, section: PilotSection): boolean {
  return !scope.hiddenSections.includes(section);
}

export type AreaDecision = 'OPEN' | 'COUNTRY_CLOSED' | 'REGION_CLOSED';

/**
 * Is this place inside the pilot? A request without a region in a country
 * limited to some regions is let through: the region is optional on most
 * forms, and refusing it would push people to lie about where they are.
 */
export function areaDecision(scope: PilotScope, countryCode: string | null | undefined, regionId: string | null | undefined): AreaDecision {
  const countries = Object.keys(scope.regions);
  if (!countries.length) return 'OPEN';
  const cc = String(countryCode ?? '').trim().toUpperCase();
  if (!cc) return 'OPEN';
  const allowed = scope.regions[cc];
  if (!allowed) return 'COUNTRY_CLOSED';
  if (!allowed.length || !regionId) return 'OPEN';
  return allowed.includes(String(regionId)) ? 'OPEN' : 'REGION_CLOSED';
}

/** E.164-ish phone for the waitlist: digits with one leading +, 8 to 15 digits. */
export function cleanWaitlistPhone(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').replace(/[\s\-()]/g, '');
  const m = /^\+?(\d{8,15})$/.exec(s);
  return m ? `+${m[1]}` : null;
}
