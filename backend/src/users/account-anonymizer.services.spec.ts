import { retireServicesFootprint } from './account-anonymizer';

describe('retireServicesFootprint (account deletion, services side)', () => {
  it('cancels open jobs, hides the provider profile and withdraws offers and bids', async () => {
    const tx: any = {
      serviceJob: { updateMany: jest.fn().mockResolvedValue({ count: 2 }), update: jest.fn() },
      serviceProviderProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'p1' }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      serviceJobOffer: {
        findMany: jest.fn().mockResolvedValue([{ jobId: 'j1' }, { jobId: 'j1' }]),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        count: jest.fn().mockResolvedValue(3),
      },
      serviceJobDispatch: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      tenderBid: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const now = new Date('2026-12-07T12:00:00Z');

    const counts = await retireServicesFootprint(tx, 'u1', now);

    expect(counts).toEqual({ serviceJobsCancelled: 2, providerProfileHidden: 1, serviceOffersWithdrawn: 2, tenderBidsWithdrawn: 1 });
    expect(tx.serviceJob.updateMany).toHaveBeenCalledWith({ where: { userId: 'u1', status: 'OPEN' }, data: { status: 'CANCELLED', closedAt: now } });
    expect(tx.serviceProviderProfile.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { hiddenAt: now, hiddenReason: 'ACCOUNT_DELETED', acceptingJobs: false } }),
    );
    // One offersCount refresh per touched job.
    expect(tx.serviceJob.update).toHaveBeenCalledTimes(1);
    expect(tx.tenderBid.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'WITHDRAWN', withdrawnAt: now } }),
    );
  });

  it('touches no provider rows for a plain customer', async () => {
    const tx: any = {
      serviceJob: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      serviceProviderProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      tenderBid: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    expect(await retireServicesFootprint(tx, 'u1')).toEqual({});
  });
});
