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
      subOrders: [
        { traderId: 't1', status: 'DELIVERED' },
        { traderId: 't2', status: 'DELIVERED' },
      ],
    };

    it('404s when the order does not exist', async () => {
      prisma.order.findUnique.mockResolvedValue(null);
      await expect(
        service.create('u1', { rating: 5, orderId: 'missing' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it("404s (not 400) when reviewing another user's order — no existence oracle", async () => {
      prisma.order.findUnique.mockResolvedValue({ ...delivered, userId: 'someone-else' });
      await expect(
        service.create('u1', { rating: 5, orderId: 'o1' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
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

    it('rates only the trader whose sub-order actually fulfilled, never a rejected/cancelled one', async () => {
      // Trader X's sub-order was rejected and the item reassigned to
      // trader Y, who delivered it — the order's overall status is
      // DELIVERED (deriveOrderStatus ignores REJECTED sub-orders), but X
      // never fulfilled anything.
      prisma.order.findUnique.mockResolvedValue({
        id: 'o1',
        userId: 'u1',
        status: 'DELIVERED',
        subOrders: [
          { traderId: 'traderX', status: 'REJECTED' },
          { traderId: 'traderY', status: 'DELIVERED' },
        ],
      });
      prisma.review.findFirst.mockResolvedValue(null);
      prisma.review.create.mockResolvedValue({ id: 'r1', rating: 5, traderId: 'traderY' });
      prisma.review.findMany.mockResolvedValue([{ rating: 5 }]);
      prisma.traderProfile.update.mockResolvedValue({});

      await service.create('u1', { rating: 5, orderId: 'o1' } as any);

      expect(prisma.review.create).toHaveBeenCalledTimes(1);
      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ traderId: 'traderY' }),
        }),
      );
      expect(prisma.review.create).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ traderId: 'traderX' }),
        }),
      );
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({
        where: { id: 'traderY' },
        data: { rating: 5 },
      });
      expect(prisma.traderProfile.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'traderX' } }),
      );
    });

    it('also excludes a cancelled sub-order from the rated set', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'o1',
        userId: 'u1',
        status: 'DELIVERED',
        subOrders: [
          { traderId: 'traderX', status: 'CANCELLED' },
          { traderId: 'traderY', status: 'DELIVERED' },
        ],
      });
      prisma.review.findFirst.mockResolvedValue(null);
      prisma.review.create.mockResolvedValue({ id: 'r1', rating: 3, traderId: 'traderY' });
      prisma.review.findMany.mockResolvedValue([{ rating: 3 }]);
      prisma.traderProfile.update.mockResolvedValue({});

      await service.create('u1', { rating: 3, orderId: 'o1' } as any);

      expect(prisma.review.create).toHaveBeenCalledTimes(1);
      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ traderId: 'traderY' }) }),
      );
    });

    it('returns 201 and still attempts every trader even when one rating recompute throws', async () => {
      prisma.order.findUnique.mockResolvedValue(delivered);
      prisma.review.findFirst.mockResolvedValue(null);
      let seq = 0;
      prisma.review.create.mockImplementation(async ({ data }: any) => ({
        id: `r${++seq}`,
        rating: data.rating,
        traderId: data.traderId,
      }));
      prisma.review.findMany.mockResolvedValue([{ rating: 5 }]);
      prisma.traderProfile.update.mockImplementation(async ({ where }: any) => {
        if (where.id === 't1') throw new Error('db hiccup');
        return {};
      });

      // Must not throw / must not turn into a 500 — the review is already
      // committed by the time these updates run.
      const res = await service.create('u1', { rating: 5, orderId: 'o1' } as any);

      expect(res.id).toBe('r1');
      // Both traders were attempted despite t1 throwing.
      expect(prisma.traderProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 't1' } }),
      );
      expect(prisma.traderProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 't2' } }),
      );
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

  describe('create (no orderId — item review, purchase-gated)', () => {
    it('creates an item review for a customer with a DELIVERED order containing the item', async () => {
      prisma.order.findFirst.mockResolvedValue({ id: 'o1' });
      prisma.review.findFirst.mockResolvedValue(null);
      prisma.review.create.mockResolvedValue({ id: 'r2', itemId: 'i1', rating: 2 });
      prisma.review.findMany.mockResolvedValue([{ rating: 2 }]); // item-rating recompute (no-op)

      const res = await service.create('u1', { rating: 2, itemId: 'i1' } as any);

      expect(prisma.$queryRaw).toHaveBeenCalled(); // user row locked
      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: { userId: 'u1', status: 'DELIVERED', orderItems: { some: { itemId: 'i1' } } },
        select: { id: true },
      });
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
      expect(res.id).toBe('r2');
    });

    it('400s when the customer never received the item', async () => {
      prisma.order.findFirst.mockResolvedValue(null);
      await expect(
        service.create('u1', { rating: 1, itemId: 'i1' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('400s on a second review of the same item by the same customer', async () => {
      prisma.order.findFirst.mockResolvedValue({ id: 'o1' });
      prisma.review.findFirst.mockResolvedValue({ id: 'existing' });
      await expect(
        service.create('u1', { rating: 1, itemId: 'i1' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.review.findFirst).toHaveBeenCalledWith({
        where: { userId: 'u1', itemId: 'i1' },
        select: { id: true },
      });
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('400s when neither orderId nor itemId is given', async () => {
      await expect(service.create('u1', { rating: 5 } as any)).rejects.toBeInstanceOf(
        BadRequestException,
      );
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

    it("customer: collapses the fanned-out rows into the single review they submitted, with no supplier identity and no row-count leak", async () => {
      const createdAt = new Date('2026-09-01T00:00:00.000Z');
      // Two fanned-out rows behind one submission (one per fulfilling
      // trader) — the customer must see exactly one, not two.
      prisma.review.findMany.mockResolvedValue([
        {
          id: 'rv-b',
          orderId: 'o9',
          traderId: 't2',
          rating: 4,
          comment: 'great',
          createdAt,
          updatedAt: createdAt,
          isVerified: true,
          userId: 'u1',
          user: { id: 'u1', name: 'Test Customer' },
        },
        {
          id: 'rv-a',
          orderId: 'o9',
          traderId: 't1',
          rating: 4,
          comment: 'great',
          createdAt,
          updatedAt: createdAt,
          isVerified: true,
          userId: 'u1',
          user: { id: 'u1', name: 'Test Customer' },
        },
      ]);
      prisma.order.findUnique.mockResolvedValue({ userId: 'u1' });

      const res = await service.getOrderReviews('o9', 'u1', 'CUSTOMER');

      expect(res).toEqual([
        { id: 'rv-b', rating: 4, comment: 'great', createdAt, user: { id: 'u1', name: 'Test Customer' } },
      ]);
      expect(JSON.stringify(res)).not.toContain('traderId');
      expect(JSON.stringify(res)).not.toContain('t1');
      expect(JSON.stringify(res)).not.toContain('t2');
    });

    it('customer: an order with no reviews returns an empty array', async () => {
      prisma.review.findMany.mockResolvedValue([]);
      prisma.order.findUnique.mockResolvedValue({ userId: 'u1' });

      const res = await service.getOrderReviews('o9', 'u1', 'CUSTOMER');

      expect(res).toEqual([]);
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
