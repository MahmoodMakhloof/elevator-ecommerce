const DONE_ORDER = new Set(['DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED'])
const DONE_SERVICE = new Set(['COMPLETED', 'CANCELLED', 'DECLINED'])
const OPEN_PROJECT = new Set(['DRAFT', 'PENDING_QUOTES', 'QUOTED'])
const up = (s?: string) => (s ?? '').toUpperCase()

export type AccountSummary = {
  activeOrders: number; openServiceRequests: number; activeContracts: number; walletBalance: number | null; tierName: string | null
  /** Projects still being specified or quoted (not ordered, not cancelled). */
  openProjects: number
  /** ISO date of the earliest upcoming SCHEDULED visit on an active contract, or null. */
  nextMaintenanceVisit: string | null
}

type Visit = { scheduledFor?: string; status?: string }

/** Earliest SCHEDULED visit from today (UTC calendar day — visits are stored as UTC midnight) onwards. */
function nextVisit(contracts: { status?: string; visits?: Visit[] | null }[], now: Date): string | null {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  let best: { at: number; iso: string } | null = null
  for (const c of contracts) {
    if (up(c.status) !== 'ACTIVE') continue
    for (const v of c.visits ?? []) {
      if (up(v.status) !== 'SCHEDULED' || !v.scheduledFor) continue
      const at = Date.parse(v.scheduledFor)
      if (!Number.isFinite(at) || at < today) continue
      if (!best || at < best.at) best = { at, iso: v.scheduledFor }
    }
  }
  return best?.iso ?? null
}

/**
 * Collapse the account's data sources into the overview counters. Every source
 * is optional so a failed request just reads as "nothing" instead of breaking
 * the page. `loyalty` mirrors `LoyaltyProfile`, whose `tier` is the
 * `LoyaltyTier` string union ("BRONZE" | "SILVER" | "GOLD").
 *
 * There is no customer "list project orders" endpoint: every ORDERED project
 * has exactly one project order (see the /project-orders page), so ORDERED
 * projects count towards `activeOrders`. The list carries no delivery status,
 * so a delivered project order still counts until its project leaves ORDERED.
 */
export function summarizeAccount(input: {
  orders?: { status?: string }[]; serviceRequests?: { status?: string }[]
  contracts?: { status?: string; visits?: Visit[] | null }[]
  projects?: { status?: string }[]
  wallet?: { balance?: number } | null; loyalty?: { enabled?: boolean; tier?: string | null } | null
  now?: Date
}): AccountSummary {
  const projects = input.projects ?? []
  return {
    activeOrders:
      (input.orders ?? []).filter((o) => !DONE_ORDER.has(up(o.status))).length +
      projects.filter((p) => up(p.status) === 'ORDERED').length,
    openServiceRequests: (input.serviceRequests ?? []).filter((r) => !DONE_SERVICE.has(up(r.status))).length,
    activeContracts: (input.contracts ?? []).filter((c) => up(c.status) === 'ACTIVE').length,
    walletBalance: typeof input.wallet?.balance === 'number' ? input.wallet.balance : null,
    tierName: input.loyalty?.enabled ? input.loyalty.tier || null : null,
    openProjects: projects.filter((p) => OPEN_PROJECT.has(up(p.status))).length,
    nextMaintenanceVisit: nextVisit(input.contracts ?? [], input.now ?? new Date()),
  }
}
