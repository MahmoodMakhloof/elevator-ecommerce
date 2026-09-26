import { NotFoundException } from '@nestjs/common';
import { TradersService } from './traders.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('TradersService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: TradersService;

  beforeEach(() => {
    prisma = createMockPrisma([
      'traderProfile',
      'user',
      'section',
      'supplierListing',
      'review',
    ]);
    service = new TradersService(prisma as any);
  });

  describe('findAll', () => {
    const traders = [
      { id: 't1', rating: 2 },
      { id: 't2', rating: 5 },
      { id: 't3', rating: 4 },
    ];

    it('queries only active and verified profiles', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([...traders]);
      await service.findAll();
      expect(prisma.traderProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true, isVerified: true } }),
      );
    });

    it('sorts by rating descending when sortBy=rating', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([...traders]);
      const result = await service.findAll('rating');
      expect(result.map((t: any) => t.id)).toEqual(['t2', 't3', 't1']);
    });

    it('applies the limit after sorting', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([...traders]);
      const result = await service.findAll('rating', 2);
      expect(result.map((t: any) => t.id)).toEqual(['t2', 't3']);
    });
  });

  describe('findOne / findBySlug / getMyProfile', () => {
    it('findOne throws NotFoundException for unknown id', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.findOne('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('findBySlug throws NotFoundException for unknown slug', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.findBySlug('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('getMyProfile throws NotFoundException when user has no profile', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.getMyProfile('u1')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateMyProfile', () => {
    const profile = { id: 't1', userId: 'u1' };

    it('throws NotFoundException when profile is missing', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(
        service.updateMyProfile('u1', { companyName: 'X' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects a pickupSectionId pointing to a nonexistent section', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(profile);
      prisma.section.findUnique.mockResolvedValue(null);

      await expect(
        service.updateMyProfile('u1', { pickupSectionId: 'no-such-section' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
    });

    it('only whitelisted fields reach the update payload', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(profile);
      prisma.traderProfile.update.mockResolvedValue({ ...profile, companyName: 'New' });

      await service.updateMyProfile('u1', {
        companyName: 'New',
        // not part of the my-profile whitelist; must not be forwarded
        isActive: false,
      } as any);

      expect(prisma.traderProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'u1' },
          data: { companyName: 'New' },
        }),
      );
    });

    it('syncs phone onto the user row when provided', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(profile);
      prisma.traderProfile.update.mockResolvedValue(profile);
      prisma.user.update.mockResolvedValue({});

      await service.updateMyProfile('u1', { phone: '+20123' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { phone: '+20123' },
      });
    });
  });

  describe('deleteTrader', () => {
    it('throws NotFoundException for unknown trader', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.deleteTrader('ghost')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('deletes listings, reviews, profile and user in one transaction', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({
        id: 't1',
        userId: 'u1',
        supplierListings: [{ id: 'l1' }],
        _count: { supplierListings: 1 },
      });
      prisma.supplierListing.deleteMany.mockResolvedValue({ count: 1 });
      prisma.review.deleteMany.mockResolvedValue({ count: 0 });
      prisma.traderProfile.delete.mockResolvedValue({});
      prisma.user.delete.mockResolvedValue({});

      const result = await service.deleteTrader('t1');

      // The deletions must actually run inside a transaction — tx === mock, so
      // the per-model assertions below can't tell the difference on their own.
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.supplierListing.deleteMany).toHaveBeenCalledWith({
        where: { supplierId: 't1' },
      });
      expect(prisma.review.deleteMany).toHaveBeenCalledWith({
        where: { traderId: 't1' },
      });
      expect(prisma.traderProfile.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
      expect(result).toEqual({
        message: 'Trader deleted successfully',
        deletedListings: 1,
      });
    });
  });

  describe('updateByAdmin — deactivation revokes sessions', () => {
    const profile = { id: 't1', userId: 'u1', isActive: true, isVerified: true };

    beforeEach(() => {
      prisma.traderProfile.findUnique.mockResolvedValue(profile);
      prisma.traderProfile.update.mockResolvedValue({ ...profile });
      prisma.user.update.mockResolvedValue({});
    });

    it('bumps the owner tokenVersion when an active profile is deactivated', async () => {
      await service.updateByAdmin('t1', { isActive: false });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { tokenVersion: { increment: 1 } },
      });
    });

    it('does not touch tokenVersion for unrelated edits', async () => {
      await service.updateByAdmin('t1', { companyName: 'New' });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('does not re-bump when the profile is already inactive', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ ...profile, isActive: false });
      await service.updateByAdmin('t1', { isActive: false });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
