import { ConflictException, NotFoundException } from '@nestjs/common';
import { FavoritesService } from './favorites.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('FavoritesService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: FavoritesService;

  beforeEach(() => {
    prisma = createMockPrisma(['favorite']);
    service = new FavoritesService(prisma as any);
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
  });
});
