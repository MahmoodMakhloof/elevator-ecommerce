import { ConflictException, NotFoundException } from '@nestjs/common';
import { FavoritesService } from './favorites.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('FavoritesService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let clientItems: { enrichItem: jest.Mock };
  let service: FavoritesService;

  beforeEach(() => {
    prisma = createMockPrisma(['favorite']);
    // Mirrors ClientItemsService.enrichItem: attaches the pricing-engine
    // shape (finalPrice + stockAvailability) the client grid relies on.
    clientItems = {
      enrichItem: jest.fn(async (item: any) => ({
        ...item,
        finalPrice: 5757,
        stockAvailability: { totalStock: 89, lowestLeadTime: 7, isAvailable: true },
      })),
    };
    service = new FavoritesService(prisma as any, clientItems as any);
  });

  describe('add', () => {
    it('409s when the item is already favorited (not idempotent)', async () => {
      prisma.favorite.findUnique.mockResolvedValue({ id: 'f1' });
      await expect(service.add('u1', 'i1')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.favorite.create).not.toHaveBeenCalled();
    });

    it('creates the favorite keyed by (userId, itemId)', async () => {
      prisma.favorite.findUnique.mockResolvedValue(null);
      prisma.favorite.create.mockResolvedValue({ id: 'f1', userId: 'u1', itemId: 'i1' });

      const res = await service.add('u1', 'i1');

      expect(prisma.favorite.findUnique).toHaveBeenCalledWith({
        where: { userId_itemId: { userId: 'u1', itemId: 'i1' } },
      });
      expect(prisma.favorite.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: { userId: 'u1', itemId: 'i1' } }),
      );
      expect(res.id).toBe('f1');
    });
  });

  describe('remove', () => {
    it('404s when the favorite does not exist for this user', async () => {
      prisma.favorite.findUnique.mockResolvedValue(null);
      await expect(service.remove('u1', 'i1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.favorite.delete).not.toHaveBeenCalled();
    });

    it('deletes by the composite key and confirms', async () => {
      prisma.favorite.findUnique.mockResolvedValue({ id: 'f1' });
      prisma.favorite.delete.mockResolvedValue({});

      const res = await service.remove('u1', 'i1');

      expect(prisma.favorite.delete).toHaveBeenCalledWith({
        where: { userId_itemId: { userId: 'u1', itemId: 'i1' } },
      });
      expect(res.message).toMatch(/removed/i);
    });
  });

  describe('findAll', () => {
    it('scopes to the calling user, newest first', async () => {
      prisma.favorite.findMany.mockResolvedValue([]);
      await service.findAll('u1');
      expect(prisma.favorite.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'u1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
    });

    it('enriches each favorite item with pricing/stock (not the raw DB row)', async () => {
      // The grid renders fav.item via ProductCard, which reads
      // item.stockAvailability.isAvailable and item.finalPrice. A raw item
      // lacks both, so every saved item falsely shows "Out of Stock" / EGP 0.
      prisma.favorite.findMany.mockResolvedValue([
        {
          id: 'f1',
          itemId: 'i1',
          item: { id: 'i1', name: 'Overspeed Governor', category: { id: 'c1' } },
        },
      ]);

      const res = await service.findAll('u1');

      // With the user id, so a verified pro gets their pro price.
      expect(clientItems.enrichItem).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'i1' }),
        'u1',
      );
      expect(res[0].item.stockAvailability.isAvailable).toBe(true);
      expect(res[0].item.finalPrice).toBe(5757);
      // The favorite wrapper fields the frontend reads must survive enrichment.
      expect(res[0].itemId).toBe('i1');
    });
  });
});
