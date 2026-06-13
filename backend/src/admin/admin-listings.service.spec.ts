import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminListingsService } from './admin-listings.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('AdminListingsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let notifications: { create: jest.Mock };
  let service: AdminListingsService;

  beforeEach(() => {
    prisma = createMockPrisma(['supplierListing', 'listingPriceHistory']);
    notifications = { create: jest.fn() };
    service = new AdminListingsService(prisma as any, notifications as any);
  });

  describe('findPendingReview', () => {
    it('returns PENDING_REVIEW listings with item, supplier and latest audit row', async () => {
      prisma.supplierListing.findMany.mockResolvedValue([{ id: 'l1' }]);

      const res = await service.findPendingReview();

      expect(prisma.supplierListing.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'PENDING_REVIEW' },
          include: expect.objectContaining({
            item: expect.anything(),
            supplier: expect.anything(),
            priceHistory: expect.objectContaining({ take: 1 }),
          }),
        }),
      );
      expect(res).toEqual([{ id: 'l1' }]);
    });
  });

  describe('review', () => {
    const PENDING = {
      id: 'l1',
      status: 'PENDING_REVIEW',
      supplierId: 'tp1',
      itemId: 'i1',
      supplierPrice: 10,
      item: { name: 'Motor' },
    };

    it('404s when the listing is missing', async () => {
      prisma.supplierListing.findUnique.mockResolvedValue(null);
      await expect(service.review('admin1', 'nope', 'APPROVE')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rejects listings that are not pending review', async () => {
      prisma.supplierListing.findUnique.mockResolvedValue({ ...PENDING, status: 'ACTIVE' });
      await expect(service.review('admin1', 'l1', 'APPROVE')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('APPROVE activates the listing, records an ADMIN_REVIEW audit row and notifies the supplier', async () => {
      prisma.supplierListing.findUnique.mockResolvedValue(PENDING);
      prisma.supplierListing.update.mockResolvedValue({ ...PENDING, status: 'ACTIVE' });

      const res = await service.review('admin1', 'l1', 'APPROVE');

      expect(prisma.supplierListing.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'l1' }, data: { status: 'ACTIVE' } }),
      );
      expect(prisma.listingPriceHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          listingId: 'l1',
          changedById: 'admin1',
          source: 'ADMIN_REVIEW',
          oldPrice: 10,
          newPrice: 10,
          verdict: 'OK',
        }),
      });
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ traderId: 'tp1', type: 'LISTING_PRICE_FLAGGED' }),
      );
      expect(res.status).toBe('ACTIVE');
    });

    it('REJECT deactivates the listing', async () => {
      prisma.supplierListing.findUnique.mockResolvedValue(PENDING);
      prisma.supplierListing.update.mockResolvedValue({ ...PENDING, status: 'INACTIVE' });

      await service.review('admin1', 'l1', 'REJECT');

      expect(prisma.supplierListing.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'INACTIVE' } }),
      );
    });

    it('throws on an unknown action', async () => {
      prisma.supplierListing.findUnique.mockResolvedValue(PENDING);
      await expect(service.review('admin1', 'l1', 'MAYBE' as any)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('priceHistory', () => {
    it('returns the audit trail newest first', async () => {
      prisma.listingPriceHistory.findMany.mockResolvedValue([{ id: 'h1' }]);

      const res = await service.priceHistory('l1');

      expect(prisma.listingPriceHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { listingId: 'l1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(res).toEqual([{ id: 'h1' }]);
    });
  });
});
