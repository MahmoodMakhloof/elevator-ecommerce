import { describe, it, expect } from 'vitest'
import { summarizeAccount } from './summary'

describe('summarizeAccount', () => {
  it('counts only in-flight items', () => {
    expect(summarizeAccount({
      orders: [{ status: 'PENDING' }, { status: 'SHIPPED' }, { status: 'DELIVERED' }, { status: 'CANCELLED' }],
      serviceRequests: [{ status: 'SCHEDULED' }, { status: 'COMPLETED' }, { status: 'DECLINED' }],
      contracts: [{ status: 'ACTIVE' }, { status: 'EXPIRED' }],
      wallet: { balance: 250 },
      // LoyaltyProfile.tier is the LoyaltyTier string union ("BRONZE" | "SILVER" | "GOLD"), not an object.
      loyalty: { enabled: true, tier: 'GOLD' },
    })).toEqual({ activeOrders: 2, openServiceRequests: 1, activeContracts: 1, walletBalance: 250, tierName: 'GOLD' })
  })
  it('hides the tier when the loyalty programme is disabled', () => {
    expect(summarizeAccount({ loyalty: { enabled: false, tier: 'BRONZE' } }).tierName).toBeNull()
  })
  it('tolerates failed/missing sources', () => {
    expect(summarizeAccount({})).toEqual({ activeOrders: 0, openServiceRequests: 0, activeContracts: 0, walletBalance: null, tierName: null })
  })
})
