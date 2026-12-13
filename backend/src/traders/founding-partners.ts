/**
 * Founding partners («شريك مؤسس») — pure rules, no Nest/Prisma.
 *
 * Two kinds share one programme: SUPPLIER (open-market plan SUBSCRIBED for N months, priority
 * dispatch, badge) and FACTORY (cabin manufacturer: badge + priority in the cabin fallback chain
 * among equally priced factories; pricing is never touched). Each kind has a per-country cap
 * made of numbered seats (FoundingSlot); manual and automatic grants both take a seat and a
 * revoke frees it. Switches live in the settings registry (founding.*), off by default.
 */

export type FoundingKind = 'SUPPLIER' | 'FACTORY';

export const FOUNDING_KEYS = {
  enabled: 'founding.enabled',
  autoAssign: 'founding.autoAssign',
  maxSuppliers: 'founding.maxSuppliers',
  maxFactories: 'founding.maxFactories',
  supplierMonths: 'founding.supplierMonths',
  factoryMonths: 'founding.factoryMonths',
  legacyMax: 'market.foundingMaxPerCountry',
  legacyMonths: 'market.foundingFreeMonths',
} as const;

export const FOUNDING_DEFAULTS = { maxSuppliers: 10, maxFactories: 5, supplierMonths: 12, factoryMonths: 12, legacyMax: 50, legacyMonths: 12 } as const;

export interface FoundingConfig {
  enabled: boolean;
  autoAssign: boolean;
  maxSuppliers: number;
  maxFactories: number;
  supplierMonths: number;
  factoryMonths: number;
}

function flag(v: string | null | undefined, def: boolean): boolean {
  const s = (v ?? '').trim().toLowerCase();
  if (s === '1' || s === 'true') return true;
  if (s === '0' || s === 'false') return false;
  return def;
}

function int(v: string | null | undefined, min: number, max: number): number | null {
  const s = (v ?? '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/**
 * Resolve the programme settings from the stored rows (key → value).
 * Back-compat: a supplier cap / free period saved under the original
 * `market.foundingMaxPerCountry` / `market.foundingFreeMonths` keys keeps applying until the
 * new key is saved; with the programme OFF and nothing saved under the new key, suppliers keep
 * the original behaviour (legacy value, else the original default of 50 seats / 12 months).
 */
export function resolveFoundingConfig(stored: Record<string, string | null | undefined>): FoundingConfig {
  const enabled = flag(stored[FOUNDING_KEYS.enabled], false);
  const autoAssign = flag(stored[FOUNDING_KEYS.autoAssign], true);
  const newMax = int(stored[FOUNDING_KEYS.maxSuppliers], 0, 1000);
  const legacyMax = int(stored[FOUNDING_KEYS.legacyMax], 1, 1000);
  const newMonths = int(stored[FOUNDING_KEYS.supplierMonths], 1, 60);
  const legacyMonths = int(stored[FOUNDING_KEYS.legacyMonths], 1, 60);
  return {
    enabled,
    autoAssign,
    maxSuppliers: newMax ?? legacyMax ?? (enabled ? FOUNDING_DEFAULTS.maxSuppliers : FOUNDING_DEFAULTS.legacyMax),
    maxFactories: int(stored[FOUNDING_KEYS.maxFactories], 0, 1000) ?? FOUNDING_DEFAULTS.maxFactories,
    supplierMonths: newMonths ?? legacyMonths ?? FOUNDING_DEFAULTS.supplierMonths,
    factoryMonths: int(stored[FOUNDING_KEYS.factoryMonths], 1, 60) ?? FOUNDING_DEFAULTS.factoryMonths,
  };
}

export function capFor(kind: FoundingKind, c: FoundingConfig): number {
  return kind === 'SUPPLIER' ? c.maxSuppliers : c.maxFactories;
}

export function monthsFor(kind: FoundingKind, c: FoundingConfig): number {
  return kind === 'SUPPLIER' ? c.supplierMonths : c.factoryMonths;
}

/** Which founding kinds an account can hold (a business may be both a supplier and a factory). */
export function kindsOf(p: { isSupplier: boolean; isCabinManufacturer: boolean }): FoundingKind[] {
  const out: FoundingKind[] = [];
  if (p.isSupplier) out.push('SUPPLIER');
  if (p.isCabinManufacturer) out.push('FACTORY');
  return out;
}

/**
 * The lowest free seat number in 1..cap, or null when the country is full. `taken` are the seat
 * numbers already used. Seats above the cap (the cap was lowered later) still count as used, so
 * the number of partners can never exceed the cap through new grants.
 */
export function pickFreeSlot(taken: number[], cap: number): number | null {
  if (taken.length >= cap) return null;
  const used = new Set(taken);
  for (let n = 1; n <= cap; n++) if (!used.has(n)) return n;
  return null;
}

export type GrantDecision = { ok: true; slot: number } | { ok: false; reason: 'DISABLED' | 'ALREADY' | 'CAP_REACHED' };

/** Whether (and where) a grant can happen. `auto` grants additionally need the programme and auto-assign switches on. */
export function decideGrant(i: { kind: FoundingKind; auto: boolean; already: boolean; config: FoundingConfig; taken: number[] }): GrantDecision {
  if (i.already) return { ok: false, reason: 'ALREADY' };
  if (i.auto && !(i.config.enabled && i.config.autoAssign)) return { ok: false, reason: 'DISABLED' };
  const slot = pickFreeSlot(i.taken, capFor(i.kind, i.config));
  return slot == null ? { ok: false, reason: 'CAP_REACHED' } : { ok: true, slot };
}

/**
 * Cabin fallback chain: among factories quoting the SAME cost, founding factories go first.
 * Every cost group keeps the positions it already had in the chain, so a founding factory can
 * only move ahead of equally priced rivals, never ahead of a cheaper or dearer one.
 */
export function prioritiseFoundingFactories<T extends { cost: { comparedTo(o: any): number }; isFounding?: boolean }>(ranked: T[]): T[] {
  const groups: number[][] = [];
  ranked.forEach((m, i) => {
    const g = groups.find((idx) => ranked[idx[0]].cost.comparedTo(m.cost) === 0);
    if (g) g.push(i);
    else groups.push([i]);
  });
  const out = [...ranked];
  for (const idx of groups) {
    if (idx.length < 2) continue;
    const members = idx.map((i) => ranked[i]);
    const ordered = [...members.filter((m) => m.isFounding), ...members.filter((m) => !m.isFounding)];
    idx.forEach((pos, k) => (out[pos] = ordered[k]));
  }
  return out;
}
