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
