/**
 * Pilot scope in the trader portal (docs/PILOT.md). The backend owns the rules
 * (GET /public/pilot: sections the admin has closed for now); this maps the
 * sidebar items onto those sections so a closed section disappears from the
 * menu and its pages show the «not available» note instead of a page whose
 * calls would be refused. Same sections and fail-open rule as the website and
 * the business app: everything is open when the API says so or cannot be reached.
 */
export const PILOT_SECTIONS = ["market", "store", "technicians", "tenders", "used", "projects", "studio"] as const;
export type PilotSection = (typeof PILOT_SECTIONS)[number];

export interface PilotScope {
  hiddenSections: PilotSection[];
}

export const OPEN_PILOT: PilotScope = { hiddenSections: [] };

/**
 * Sidebar item key → pilot section. Items not listed (home, inbox, team, balance…) are never closed.
 * Only the entry points for NEW business close with a section. Orders already placed (store orders,
 * returns, cabin orders with a deposit held) always stay reachable: the supplier / factory still has to
 * ship, refund or deliver them, so hiding them would block money that is already moving. Same rule as
 * the business app, which hides only the entry points too.
 */
const NAV_SECTION: Record<string, PilotSection> = {
  market: "market",
  used: "used",
  tenders: "tenders",
  // The parts store: new listings and item requests (orders and returns stay open).
  listings: "store",
  "item-requests": "store",
  // The cabin studio's factory side: the catalogue (cabin orders stay open).
  "cabin-catalog": "studio",
};

export function sectionOfNavKey(key: string): PilotSection | null {
  return NAV_SECTION[key] ?? null;
}

export function parsePilot(raw: unknown): PilotScope {
  const list = raw && typeof raw === "object" ? (raw as { hiddenSections?: unknown }).hiddenSections : null;
  if (!Array.isArray(list)) return OPEN_PILOT;
  return { hiddenSections: list.filter((s): s is PilotSection => (PILOT_SECTIONS as readonly string[]).includes(String(s))) };
}

/** Is the sidebar item `key` open under this scope? Unknown keys and no scope: open. */
export function isNavKeyOpen(scope: PilotScope | null | undefined, key: string): boolean {
  const section = sectionOfNavKey(key);
  if (!section || !scope) return true;
  return !scope.hiddenSections.includes(section);
}
