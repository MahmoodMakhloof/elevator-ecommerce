/**
 * Pilot scope on the website (docs/PILOT.md). The backend owns the rules
 * (GET /public/pilot); this maps the site's links onto its sections so a
 * hidden section disappears from the header, drawer, footer, home and sitemap.
 * Everything is open when the API says so or cannot be reached.
 */
export const PILOT_SECTIONS = ["market", "store", "technicians", "tenders", "used", "projects", "studio"] as const;
export type PilotSection = (typeof PILOT_SECTIONS)[number];

export interface PilotScope {
  hiddenSections: PilotSection[];
}

export const OPEN_PILOT: PilotScope = { hiddenSections: [] };

/** Link prefix → section. Longest prefixes first; shared pages (/need, /, /about…) belong to none. */
const PREFIXES: Array<[string, PilotSection]> = [
  ["/projects-gallery", "projects"],
  ["/technicians", "technicians"],
  ["/services", "technicians"],
  ["/cabin-orders", "studio"],
  ["/studio", "studio"],
  ["/tenders", "tenders"],
  ["/used", "used"],
  ["/projects", "projects"],
  ["/market", "market"],
  ["/items", "store"],
  ["/categories", "store"],
  ["/brands", "store"],
  ["/cart", "store"],
  ["/checkout", "store"],
  ["/orders", "store"],
];

export function sectionOfHref(href: string | null | undefined): PilotSection | null {
  const path = String(href ?? "").split(/[?#]/)[0];
  if (!path.startsWith("/")) return null;
  for (const [prefix, section] of PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return section;
  }
  return null;
}

export function parsePilot(raw: unknown): PilotScope {
  const list = raw && typeof raw === "object" ? (raw as { hiddenSections?: unknown }).hiddenSections : null;
  if (!Array.isArray(list)) return OPEN_PILOT;
  return { hiddenSections: list.filter((s): s is PilotSection => (PILOT_SECTIONS as readonly string[]).includes(String(s))) };
}

export function isSectionOpen(scope: PilotScope | null | undefined, section: PilotSection | null): boolean {
  if (!section || !scope) return true;
  return !scope.hiddenSections.includes(section);
}

/** Is a link to `href` shown? Links outside every section always are. */
export function isHrefOpen(scope: PilotScope | null | undefined, href: string | null | undefined): boolean {
  return isSectionOpen(scope, sectionOfHref(href));
}

/** API refusals the request forms turn into the waitlist card / a friendly message. */
export function pilotRefusal(err: unknown): { code: "PILOT_OUT_OF_AREA" | "PILOT_SECTION_CLOSED"; message?: string } | null {
  const body = (err as { response?: { data?: unknown }; data?: unknown; body?: unknown }) ?? {};
  const data = (body.response?.data ?? body.data ?? body.body ?? err) as { code?: unknown; message?: unknown } | null;
  const code = data && typeof data === "object" ? data.code : null;
  if (code === "PILOT_OUT_OF_AREA" || code === "PILOT_SECTION_CLOSED") {
    return { code, message: typeof data?.message === "string" ? data.message : undefined };
  }
  return null;
}
