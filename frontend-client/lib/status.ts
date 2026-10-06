// lib/status.ts — the ONE status → colour mapping (spec §6; replaces 11 local maps in Wave 1).
// 'secondary' (neutral grey) is only ever produced by a domain override below — the global sets never return it.
export type StatusTone = 'success' | 'warning' | 'info' | 'destructive' | 'secondary'

/**
 * Some domains read a status differently from the global sets. Tone meaning on
 * service/maintenance pages: warning = the customer must act; info = waiting on
 * Montra / in progress; success = done; destructive = failed/expired/void;
 * secondary = a neutral end state that needs no alarm.
 */
export type StatusDomain = 'service-request' | 'maintenance-subscription' | 'maintenance-invoice' | 'maintenance-visit' | 'support-ticket'

const SUCCESS = new Set(['DELIVERED', 'COMPLETED', 'PAID', 'APPROVED', 'PARTIALLY_APPROVED', 'PARTIALLY_COMPLETED', 'ACTIVE', 'RESOLVED', 'ACCEPTED', 'DONE', 'CONFIRMED_PAID'])
const WARNING = new Set(['PENDING', 'PENDING_PAYMENT', 'PROCESSING', 'CONFIRMED', 'SHIPPED', 'ASSIGNED', 'IN_PROGRESS', 'SCHEDULED', 'INSPECTED', 'RECEIPT_SUBMITTED', 'UNDER_REVIEW', 'PAUSED', 'OPEN', 'UNPAID', 'RE_SCHEDULED', 'PENDING_QUOTES'])
const DESTRUCTIVE = new Set(['CANCELLED', 'REJECTED', 'PARTIALLY_REJECTED', 'FAILED', 'DELIVERY_FAILED', 'DECLINED', 'EXPIRED', 'MISSED', 'VOID'])

const DOMAIN_OVERRIDES: Record<StatusDomain, Partial<Record<string, StatusTone>>> = {
  'service-request': {
    QUOTED: 'warning', ACCEPTED: 'warning',
    RECEIPT_SUBMITTED: 'info', SCHEDULED: 'info', INSPECTED: 'info', IN_PROGRESS: 'info',
    DECLINED: 'secondary',
  },
  'maintenance-subscription': {},
  'maintenance-invoice': { RECEIPT_SUBMITTED: 'info' },
  'maintenance-visit': { SCHEDULED: 'info', CANCELLED: 'secondary' },
  // A customer can't act on a ticket once it's filed, so OPEN/PENDING both mean
  // "with Montra" (info), not amber; CLOSED is a calm end state.
  'support-ticket': { OPEN: 'info', PENDING: 'info', CLOSED: 'secondary' },
}

/** Without `domain` the result is exactly the global mapping (orders, returns, cabins, projects …). */
export function statusTone(status: string | null | undefined, domain?: StatusDomain): StatusTone {
  const s = (status ?? '').toUpperCase()
  const override = domain ? DOMAIN_OVERRIDES[domain][s] : undefined
  if (override) return override
  if (SUCCESS.has(s)) return 'success'
  if (WARNING.has(s)) return 'warning'
  if (DESTRUCTIVE.has(s)) return 'destructive'
  return 'info'
}
