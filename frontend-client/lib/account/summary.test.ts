import { describe, it, expect } from 'vitest'
import { summarizeAccount } from './summary'

const NOW = new Date('2026-10-06T10:00:00Z')

describe('summarizeAccount', () => {
  it('counts only in-flight items', () => {
    expect(summarizeAccount({
      orders: [{ status: 'PENDING' }, { status: 'SHIPPED' }, { status: 'DELIVERED' }, { status: 'CANCELLED' }],
      serviceRequests: [{ status: 'SCHEDULED' }, { status: 'COMPLETED' }, { status: 'DECLINED' }],
      contracts: [{ status: 'ACTIVE' }, { status: 'EXPIRED' }],
      wallet: { balance: 250 },
      // LoyaltyProfile.tier is the LoyaltyTier string union ("BRONZE" | "SILVER" | "GOLD"), not an object.
      loyalty: { enabled: true, tier: 'GOLD' },
    })).toEqual({
      activeOrders: 2, openServiceRequests: 1, activeContracts: 1, walletBalance: 250, tierName: 'GOLD',
      openProjects: 0, nextMaintenanceVisit: null,
    })
  })
  it('hides the tier when the loyalty programme is disabled', () => {
    expect(summarizeAccount({ loyalty: { enabled: false, tier: 'BRONZE' } }).tierName).toBeNull()
  })
  it('tolerates failed/missing sources', () => {
    expect(summarizeAccount({})).toEqual({
      activeOrders: 0, openServiceRequests: 0, activeContracts: 0, walletBalance: null, tierName: null,
      openProjects: 0, nextMaintenanceVisit: null,
    })
  })

  describe('projects', () => {
    const projects = [
      { status: 'DRAFT' }, { status: 'PENDING_QUOTES' }, { status: 'QUOTED' },
      { status: 'ORDERED' }, { status: 'ORDERED' }, { status: 'CANCELLED' },
    ]
    it('does not count ORDERED projects as active orders (no delivery status to tell when they finish)', () => {
      expect(summarizeAccount({ orders: [{ status: 'PENDING' }], projects }).activeOrders).toBe(1)
    })
    it('counts projects still being quoted as open projects', () => {
      expect(summarizeAccount({ projects }).openProjects).toBe(3)
    })
  })

  describe('nextMaintenanceVisit', () => {
    const visit = (scheduledFor: string, status = 'SCHEDULED') => ({ scheduledFor, status })
    it('picks the earliest upcoming scheduled visit across active contracts', () => {
      expect(summarizeAccount({
        now: NOW,
        contracts: [
          { status: 'ACTIVE', visits: [visit('2026-11-02T00:00:00.000Z'), visit('2026-09-01T00:00:00.000Z', 'DONE')] },
          { status: 'ACTIVE', visits: [visit('2026-10-20T00:00:00.000Z')] },
        ],
      }).nextMaintenanceVisit).toBe('2026-10-20T00:00:00.000Z')
    })
    it('treats a visit scheduled for today as upcoming (calendar dates are UTC midnight)', () => {
      expect(summarizeAccount({
        now: NOW,
        contracts: [{ status: 'ACTIVE', visits: [visit('2026-10-06T00:00:00.000Z')] }],
      }).nextMaintenanceVisit).toBe('2026-10-06T00:00:00.000Z')
    })
    it('ignores a visit dated the day before now, even when now is late in the UTC day', () => {
      const lateNow = new Date('2026-10-06T23:59:00Z')
      expect(summarizeAccount({
        now: lateNow,
        contracts: [{ status: 'ACTIVE', visits: [visit('2026-10-05T00:00:00.000Z')] }],
      }).nextMaintenanceVisit).toBeNull()
      expect(summarizeAccount({
        now: lateNow,
        contracts: [{ status: 'ACTIVE', visits: [visit('2026-10-05T00:00:00.000Z'), visit('2026-10-06T00:00:00.000Z')] }],
      }).nextMaintenanceVisit).toBe('2026-10-06T00:00:00.000Z')
    })
    it('ignores past, non-scheduled, inactive-contract and malformed visits', () => {
      expect(summarizeAccount({
        now: NOW,
        contracts: [
          { status: 'ACTIVE', visits: [visit('2026-10-01T00:00:00.000Z'), visit('2026-10-30T00:00:00.000Z', 'CANCELLED'), visit('not-a-date')] },
          { status: 'PAUSED', visits: [visit('2026-10-10T00:00:00.000Z')] },
          { status: 'ACTIVE' },
        ],
      }).nextMaintenanceVisit).toBeNull()
    })
  })
})
