import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReviewsService } from './reviews.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('ReviewsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: ReviewsService;

  beforeEach(() => {
    prisma = createMockPrisma(['order', 'review', 'traderProfile']);
    service = new ReviewsService(prisma as any);
  });

  describe('create (orderId path)', () => {
    const delivered = {
      id: 'o1',
      userId: 'u1',
      status: 'DELIVERED',
      subOrders: [{ traderId: 't1', trader: { id: 't1' } }],
    };

    it('404s when the order does not exist', async () => {
      prisma.order.findUnique.mockResolvedValue(null);
      await expect(
        service.create('u1', { rating: 5, orderId: 'missing' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it("400s when reviewing another user's order", async () => {
      prisma.order.findUnique.mockResolvedValue({ ...delivered, userId: 'someone-else' });
      await expect(
        service.create('u1', { rating: 5, orderId: 'o1' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('400s when the order is not DELIVERED', async () => {
      prisma.order.findUnique.mockResolvedValue({ ...delivered, status: 'SHIPPED' });
      await expect(
        service.create('u1', { rating: 5, orderId: 'o1' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('400s on a duplicate review for the same order+trader', async () => {
      prisma.order.findUnique.mockResolvedValue(delivered);
      prisma.review.findFirst.mockResolvedValue({ id: 'existing' });
      await expect(
        service.create('u1', { rating: 5, orderId: 'o1', traderId: 't1' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.review.findFirst).toHaveBeenCalledWith({
        where: { userId: 'u1', orderId: 'o1', traderId: 't1' },
      });
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('defaults traderId from the first sub-order and re-averages the trader rating', async () => {
      prisma.order.findUnique.mockResolvedValue(delivered);
      prisma.review.findFirst.mockResolvedValue(null);
      prisma.review.create.mockResolvedValue({ id: 'r1', rating: 5, traderId: 't1' });
      prisma.review.findMany.mockResolvedValue([{ rating: 5 }, { rating: 3 }]);
      prisma.traderProfile.update.mockResolvedValue({});

      const res = await service.create('u1', { rating: 5, orderId: 'o1' } as any);

      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'u1', orderId: 'o1', traderId: 't1', rating: 5 }),
        }),
      );
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: { rating: 4 }, // (5 + 3) / 2
      });
      expect(res.id).toBe('r1');
    });
  });

  describe('create (no orderId — real rule: no purchase gating)', () => {
    it('creates an item-only review without consulting orders and without touching trader rating', async () => {
      prisma.review.create.mockResolvedValue({ id: 'r2', itemId: 'i1', rating: 2 });
      prisma.review.findMany.mockResolvedValue([{ rating: 2 }]); // item-rating recompute (no-op)

      const res = await service.create('u1', { rating: 2, itemId: 'i1' } as any);

      expect(prisma.order.findUnique).not.toHaveBeenCalled();
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
      expect(res.id).toBe('r2');
    });
  });

  describe('getReviewableOrders', () => {
    it('drops fully-reviewed orders and maps unreviewed sub-orders on the rest, without naming any trader', async () => {
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o1',
          subOrders: [{ id: 'so1', traderId: 't1' }],
        },
        {
          id: 'o2',
          subOrders: [
            { id: 'so2', traderId: 't1' },
            { id: 'so3', traderId: 't2' },
          ],
        },
      ]);
      // o1's only trader already reviewed; o2 has t1 reviewed but not t2.
      prisma.review.findMany.mockResolvedValue([
        { orderId: 'o1', traderId: 't1' },
        { orderId: 'o2', traderId: 't1' },
      ]);

      const res = await service.getReviewableOrders('u1');

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1', status: 'DELIVERED' } }),
      );
      expect(res.map((o: any) => o.id)).toEqual(['o2']);
      // Only the order-line reference survives — never the trader's id or name.
      expect(res[0].unreviewedTraders).toEqual([{ subOrderId: 'so3' }]);
      expect(JSON.stringify(res)).not.toContain('t1');
      expect(JSON.stringify(res)).not.toContain('t2');
    });
  });

  describe('getOrderReviews', () => {
    it('queries reviews scoped to the order, newest first', async () => {
      prisma.review.findMany.mockResolvedValue([]);
      await service.getOrderReviews('o9');
      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orderId: 'o9' },
          orderBy: { createdAt: 'desc' },
        }),
      );
    });
  });
});
