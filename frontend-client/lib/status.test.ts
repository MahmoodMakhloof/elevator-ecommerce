import { describe, it, expect } from 'vitest'
import { statusTone } from './status'

describe('statusTone', () => {
  it.each([
    ['DELIVERED', 'success'], ['completed', 'success'], ['PAID', 'success'], ['APPROVED', 'success'], ['ACTIVE', 'success'], ['RESOLVED', 'success'],
    ['PENDING', 'warning'], ['SHIPPED', 'warning'], ['IN_PROGRESS', 'warning'], ['RECEIPT_SUBMITTED', 'warning'], ['UNDER_REVIEW', 'warning'], ['PAUSED', 'warning'], ['RE_SCHEDULED', 'warning'], ['PENDING_QUOTES', 'warning'],
    ['CANCELLED', 'destructive'], ['REJECTED', 'destructive'], ['DELIVERY_FAILED', 'destructive'], ['DECLINED', 'destructive'], ['EXPIRED', 'destructive'],
    ['QUOTED', 'info'], ['REQUESTED', 'info'], ['SOMETHING_NEW', 'info'], [undefined, 'info'],
  ])('%s → %s', (s, tone) => expect(statusTone(s as string | undefined)).toBe(tone))
})

describe('statusTone — no domain is unchanged', () => {
  it.each([
    ['ACCEPTED', 'success'], ['QUOTED', 'info'], ['CANCELLED', 'destructive'], ['SCHEDULED', 'warning'],
    ['RECEIPT_SUBMITTED', 'warning'], ['INSPECTED', 'warning'], ['IN_PROGRESS', 'warning'], ['DECLINED', 'destructive'],
    ['OPEN', 'warning'], ['CLOSED', 'info'],
    ['PAID', 'success'], ['VOID', 'destructive'], ['EXPIRED', 'destructive'], ['DELIVERED', 'success'],
  ])('%s → %s', (s, tone) => expect(statusTone(s)).toBe(tone))
})

describe('statusTone — domain overrides', () => {
  it.each([
    // service-request: amber = customer must act, blue = waiting on Montra
    ['service-request', 'QUOTED', 'warning'], ['service-request', 'ACCEPTED', 'warning'],
    ['service-request', 'PENDING_PAYMENT', 'warning'],
    ['service-request', 'RECEIPT_SUBMITTED', 'info'], ['service-request', 'SCHEDULED', 'info'],
    ['service-request', 'INSPECTED', 'info'], ['service-request', 'IN_PROGRESS', 'info'],
    ['service-request', 'DECLINED', 'secondary'], ['service-request', 'PAID', 'success'],
    ['service-request', 'COMPLETED', 'success'], ['service-request', 'CANCELLED', 'destructive'],
    ['maintenance-invoice', 'RECEIPT_SUBMITTED', 'info'], ['maintenance-invoice', 'UNPAID', 'warning'],
    ['maintenance-invoice', 'PAID', 'success'], ['maintenance-invoice', 'VOID', 'destructive'],
    ['maintenance-visit', 'SCHEDULED', 'info'], ['maintenance-visit', 'CANCELLED', 'secondary'],
    ['maintenance-visit', 'DONE', 'success'], ['maintenance-visit', 'MISSED', 'destructive'],
    ['maintenance-subscription', 'ACTIVE', 'success'], ['maintenance-subscription', 'PAUSED', 'warning'],
    ['maintenance-subscription', 'EXPIRED', 'destructive'], ['maintenance-subscription', 'CANCELLED', 'destructive'],
    // support-ticket: the customer never has to act, so open/pending read as "with Montra"
    ['support-ticket', 'OPEN', 'info'], ['support-ticket', 'PENDING', 'info'],
    ['support-ticket', 'RESOLVED', 'success'], ['support-ticket', 'CLOSED', 'secondary'],
  ] as const)('%s: %s → %s', (domain, s, tone) => expect(statusTone(s, domain)).toBe(tone))

  it('is case-insensitive under a domain', () => expect(statusTone('quoted', 'service-request')).toBe('warning'))
})
