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

  describe('create (orderId path — one review per order, fanned out per trader)', () => {
    const delivered = {
      id: 'o1',
      userId: 'u1',
      status: 'DELIVERED',
      subOrders: [{ traderId: 't1' }, { traderId: 't2' }],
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

    it('400s on a duplicate review for the same order (per-order now, not per-trader)', async () => {
      prisma.order.findUnique.mockResolvedValue(delivered);
      prisma.review.findFirst.mockResolvedValue({ id: 'existing' });
      await expect(
        service.create('u1', { rating: 5, orderId: 'o1' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.review.findFirst).toHaveBeenCalledWith({
        where: { userId: 'u1', orderId: 'o1' },
      });
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('fans one rating out to every distinct fulfilling trader and re-averages each after commit', async () => {
      prisma.order.findUnique.mockResolvedValue(delivered);
      prisma.review.findFirst.mockResolvedValue(null);
      let seq = 0;
      prisma.review.create.mockImplementation(async ({ data }: any) => ({
        id: `r${++seq}`,
        rating: data.rating,
        traderId: data.traderId,
      }));
      prisma.review.findMany.mockResolvedValue([{ rating: 5 }, { rating: 3 }]);
      prisma.traderProfile.update.mockResolvedValue({});

      const res = await service.create('u1', { rating: 5, orderId: 'o1' } as any);

      expect(prisma.review.create).toHaveBeenCalledTimes(2);
      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'u1', orderId: 'o1', traderId: 't1', rating: 5 }),
        }),
      );
      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'u1', orderId: 'o1', traderId: 't2', rating: 5 }),
        }),
      );
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: { rating: 4 }, // (5 + 3) / 2
      });
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({
        where: { id: 't2' },
        data: { rating: 4 },
      });
      // Response is the first fanned-out row, with supplier identity stripped.
      expect(res.id).toBe('r1');
      expect(res.traderId).toBeUndefined();
    });

    it('still writes exactly one Review row (traderId null) when the order has no fulfilling trader on record', async () => {
      prisma.order.findUnique.mockResolvedValue({ ...delivered, subOrders: [] });
      prisma.review.findFirst.mockResolvedValue(null);
      prisma.review.create.mockResolvedValue({ id: 'r1', rating: 4, traderId: null });

      const res = await service.create('u1', { rating: 4, orderId: 'o1' } as any);

      expect(prisma.review.create).toHaveBeenCalledTimes(1);
      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ traderId: null }),
        }),
      );
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
      expect(res.id).toBe('r1');
    });

    it('locks the order row before re-checking for a duplicate review, and re-checks before writing (lock-then-recheck)', async () => {
      const calls: string[] = [];
      prisma.$queryRaw.mockImplementation(async () => {
        calls.push('lock');
        return [];
      });
      prisma.order.findUnique.mockImplementation(async () => {
        calls.push('read-order');
        return delivered;
      });
      prisma.review.findFirst.mockImplementation(async () => {
        calls.push('check-duplicate');
        return null;
      });
      prisma.review.create.mockImplementation(async ({ data }: any) => {
        calls.push(`create-review:${data.traderId}`);
        return { id: `r-${data.traderId}`, rating: data.rating, traderId: data.traderId };
      });
      prisma.review.findMany.mockResolvedValue([{ rating: 5 }]);
      prisma.traderProfile.update.mockResolvedValue({});

      await service.create('u1', { rating: 5, orderId: 'o1' } as any);

      expect(calls[0]).toBe('lock');
      expect(calls.indexOf('lock')).toBeLessThan(calls.indexOf('check-duplicate'));
      expect(calls.indexOf('check-duplicate')).toBeLessThan(calls.indexOf('create-review:t1'));
      expect(calls.indexOf('check-duplicate')).toBeLessThan(calls.indexOf('create-review:t2'));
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
    it('drops orders already reviewed by this user, without naming any trader', async () => {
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
      // o1 already has a Review row for this user; o2 does not.
      prisma.review.findMany.mockResolvedValue([{ orderId: 'o1' }]);

      const res = await service.getReviewableOrders('u1');

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1', status: 'DELIVERED' } }),
      );
      expect(res.map((o: any) => o.id)).toEqual(['o2']);
      // No per-trader breakdown survives — one review covers the whole order.
      expect((res[0] as any).unreviewedTraders).toBeUndefined();
      expect(JSON.stringify(res)).not.toContain('t1');
      expect(JSON.stringify(res)).not.toContain('t2');
    });
  });

  describe('getOrderReviews', () => {
    it('admin: returns the full rows (supplier identity included)', async () => {
      prisma.review.findMany.mockResolvedValue([{ id: 'rv1', orderId: 'o9', traderId: 't1' }]);

      const res = await service.getOrderReviews('o9', 'admin-1', 'ADMIN');

      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orderId: 'o9' },
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(prisma.order.findUnique).not.toHaveBeenCalled();
      expect(res).toEqual([{ id: 'rv1', orderId: 'o9', traderId: 't1' }]);
    });

    it("customer: returns own order's reviews with supplier identity stripped", async () => {
      prisma.review.findMany.mockResolvedValue([{ id: 'rv1', orderId: 'o9', traderId: 't1' }]);
      prisma.order.findUnique.mockResolvedValue({ userId: 'u1' });

      const res = await service.getOrderReviews('o9', 'u1', 'CUSTOMER');

      expect(res).toEqual([{ id: 'rv1', orderId: 'o9' }]);
    });

    it('customer: sees nothing for an order that is not theirs', async () => {
      prisma.review.findMany.mockResolvedValue([{ id: 'rv1', orderId: 'o9', traderId: 't1' }]);
      prisma.order.findUnique.mockResolvedValue({ userId: 'someone-else' });

      const res = await service.getOrderReviews('o9', 'u1', 'CUSTOMER');

      expect(res).toEqual([]);
    });

    it('customer: sees nothing for an unknown order', async () => {
      prisma.review.findMany.mockResolvedValue([]);
      prisma.order.findUnique.mockResolvedValue(null);

      const res = await service.getOrderReviews('missing', 'u1', 'CUSTOMER');

      expect(res).toEqual([]);
    });
  });
});
