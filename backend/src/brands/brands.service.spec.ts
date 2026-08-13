import { ConflictException, NotFoundException } from '@nestjs/common';
import { BrandsService } from './brands.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('BrandsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: BrandsService;

  beforeEach(() => {
    prisma = createMockPrisma(['brand', 'item']);
    service = new BrandsService(prisma as any);
  });

  describe('create', () => {
    it('generates a slug from the name', async () => {
      prisma.brand.findUnique.mockResolvedValue(null);
      prisma.brand.create.mockImplementation(async ({ data }: any) => ({ id: 'b1', ...data }));

      const res = await service.create({ name: 'Star  Tek & Co' } as any);

      expect(res.slug).toBe('star-tek-co');
    });

    it('suffixes the slug until it is unique', async () => {
      prisma.brand.findUnique
        .mockResolvedValueOnce({ id: 'other', slug: 'otak' })
        .mockResolvedValueOnce(null);
      prisma.brand.create.mockImplementation(async ({ data }: any) => ({ id: 'b2', ...data }));

      const res = await service.create({ name: 'OTAK' } as any);

      expect(res.slug).toBe('otak-1');
    });

    it('honours an explicitly supplied slug', async () => {
      prisma.brand.findUnique.mockResolvedValue(null);
      prisma.brand.create.mockImplementation(async ({ data }: any) => ({ id: 'b3', ...data }));

      const res = await service.create({ name: 'Mega-Electric', slug: 'mega' } as any);

      expect(res.slug).toBe('mega');
    });

    // Brand names are English in the imported data, but an admin can type Arabic.
    // Slugifying that yields an empty string, which would collide for every such brand.
    it('falls back to a generated slug when the name has no latin characters', async () => {
      prisma.brand.findUnique.mockResolvedValue(null);
      prisma.brand.create.mockImplementation(async ({ data }: any) => ({ id: 'b4', ...data }));

      const res = await service.create({ name: 'الغانم للمصاعد' } as any);

      expect(res.slug).toMatch(/^brand-/);
    });

    it('rejects a name that already exists', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: 'existing', name: 'EGEC' });

      await expect(service.create({ name: 'egec' } as any)).rejects.toThrow(ConflictException);
      expect(prisma.brand.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns only active brands by default', async () => {
      prisma.brand.findMany.mockResolvedValue([]);

      await service.findAll();

      expect(prisma.brand.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
    });

    it('includes inactive brands when asked', async () => {
      prisma.brand.findMany.mockResolvedValue([]);

      await service.findAll(true);

      expect(prisma.brand.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });

    it('includes the item count so the admin list can show it', async () => {
      prisma.brand.findMany.mockResolvedValue([]);

      await service.findAll();

      expect(prisma.brand.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ include: { _count: { select: { items: true } } } }),
      );
    });
  });

  describe('findOne', () => {
    it('throws when the brand does not exist', async () => {
      prisma.brand.findUnique.mockResolvedValue(null);

      await expect(service.findOne('ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('throws when the brand does not exist', async () => {
      prisma.brand.findUnique.mockResolvedValue(null);

      await expect(service.update('ghost', { name: 'x' } as any)).rejects.toThrow(NotFoundException);
    });

    it('rejects renaming onto another brand name', async () => {
      prisma.brand.findUnique.mockResolvedValue({ id: 'b1', name: 'OTAK', slug: 'otak' });
      prisma.brand.findFirst.mockResolvedValue({ id: 'b2', name: 'EGEC' });

      await expect(service.update('b1', { name: 'EGEC' } as any)).rejects.toThrow(ConflictException);
      expect(prisma.brand.update).not.toHaveBeenCalled();
    });

    it('allows an update that keeps the same name', async () => {
      prisma.brand.findUnique.mockResolvedValue({ id: 'b1', name: 'OTAK', slug: 'otak' });
      prisma.brand.findFirst.mockResolvedValue({ id: 'b1', name: 'OTAK' });
      prisma.brand.update.mockImplementation(async ({ data }: any) => ({ id: 'b1', ...data }));

      const res = await service.update('b1', { name: 'OTAK', logo: 'x.webp' } as any);

      expect(res.logo).toBe('x.webp');
    });
  });

  describe('remove', () => {
    it('refuses to delete a brand that still has items', async () => {
      prisma.brand.findUnique.mockResolvedValue({ id: 'b1', name: 'EGEC' });
      prisma.item.count.mockResolvedValue(450);

      await expect(service.remove('b1')).rejects.toThrow(ConflictException);
      expect(prisma.brand.delete).not.toHaveBeenCalled();
    });

    it('names the item count in the error so the admin knows what blocks it', async () => {
      prisma.brand.findUnique.mockResolvedValue({ id: 'b1', name: 'EGEC' });
      prisma.item.count.mockResolvedValue(450);

      await expect(service.remove('b1')).rejects.toThrow(/450/);
    });

    it('deletes a brand with no items', async () => {
      prisma.brand.findUnique.mockResolvedValue({ id: 'b1', name: 'Aurora' });
      prisma.item.count.mockResolvedValue(0);
      prisma.brand.delete.mockResolvedValue({ id: 'b1' });

      await service.remove('b1');

      expect(prisma.brand.delete).toHaveBeenCalledWith({ where: { id: 'b1' } });
    });

    it('throws when the brand does not exist', async () => {
      prisma.brand.findUnique.mockResolvedValue(null);

      await expect(service.remove('ghost')).rejects.toThrow(NotFoundException);
    });
  });
});
