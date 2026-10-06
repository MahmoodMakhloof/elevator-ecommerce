// lib/status.ts — the ONE status → colour mapping (spec §6; replaces 11 local maps in Wave 1).
export type StatusTone = 'success' | 'warning' | 'info' | 'destructive'

const SUCCESS = new Set(['DELIVERED', 'COMPLETED', 'PAID', 'APPROVED', 'PARTIALLY_APPROVED', 'PARTIALLY_COMPLETED', 'ACTIVE', 'RESOLVED', 'ACCEPTED', 'DONE', 'CONFIRMED_PAID'])
const WARNING = new Set(['PENDING', 'PENDING_PAYMENT', 'PROCESSING', 'CONFIRMED', 'SHIPPED', 'ASSIGNED', 'IN_PROGRESS', 'SCHEDULED', 'INSPECTED', 'RECEIPT_SUBMITTED', 'UNDER_REVIEW', 'PAUSED', 'OPEN', 'UNPAID', 'RE_SCHEDULED', 'PENDING_QUOTES'])
const DESTRUCTIVE = new Set(['CANCELLED', 'REJECTED', 'PARTIALLY_REJECTED', 'FAILED', 'DELIVERY_FAILED', 'DECLINED', 'EXPIRED', 'MISSED', 'VOID'])

export function statusTone(status: string | null | undefined): StatusTone {
  const s = (status ?? '').toUpperCase()
  if (SUCCESS.has(s)) return 'success'
  if (WARNING.has(s)) return 'warning'
  if (DESTRUCTIVE.has(s)) return 'destructive'
  return 'info'
}
