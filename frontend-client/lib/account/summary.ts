const DONE_ORDER = new Set(['DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED'])
const DONE_SERVICE = new Set(['COMPLETED', 'CANCELLED', 'DECLINED'])
const up = (s?: string) => (s ?? '').toUpperCase()

export type AccountSummary = { activeOrders: number; openServiceRequests: number; activeContracts: number; walletBalance: number | null; tierName: string | null }

/**
 * Collapse the account's data sources into the overview counters. Every source
 * is optional so a failed request just reads as "nothing" instead of breaking
 * the page. `loyalty` mirrors `LoyaltyProfile`, whose `tier` is the
 * `LoyaltyTier` string union ("BRONZE" | "SILVER" | "GOLD").
 */
export function summarizeAccount(input: {
  orders?: { status?: string }[]; serviceRequests?: { status?: string }[]; contracts?: { status?: string }[]
  wallet?: { balance?: number } | null; loyalty?: { enabled?: boolean; tier?: string | null } | null
}): AccountSummary {
  return {
    activeOrders: (input.orders ?? []).filter((o) => !DONE_ORDER.has(up(o.status))).length,
    openServiceRequests: (input.serviceRequests ?? []).filter((r) => !DONE_SERVICE.has(up(r.status))).length,
    activeContracts: (input.contracts ?? []).filter((c) => up(c.status) === 'ACTIVE').length,
    walletBalance: typeof input.wallet?.balance === 'number' ? input.wallet.balance : null,
    tierName: input.loyalty?.enabled ? input.loyalty.tier || null : null,
  }
}
