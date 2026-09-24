import { NotFoundException } from '@nestjs/common';
import { BannersService } from './banners.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('BannersService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: BannersService;

  beforeEach(() => {
    prisma = createMockPrisma(['banner']);
    service = new BannersService(prisma as any);
  });

  describe('create', () => {
    it('applies defaults order=0 and isActive=true', async () => {
      prisma.banner.create.mockResolvedValue({ id: 'b1' });
      await service.create({ title: 'T', image: 'img.png' } as any);

      expect(prisma.banner.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ title: 'T', image: 'img.png', order: 0, isActive: true }),
      });
    });

    it('keeps explicit order/isActive values (including falsy ones)', async () => {
      prisma.banner.create.mockResolvedValue({ id: 'b1' });
      await service.create({ title: 'T', image: 'i', order: 0, isActive: false } as any);

      expect(prisma.banner.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ order: 0, isActive: false }),
      });
    });
  });

  describe('hero config', () => {
    it('persists eyebrow and the ordered services list on create', async () => {
      prisma.banner.create.mockResolvedValue({ id: 'b1' });
      await service.create({
        title: 'T',
        image: 'i',
        eyebrowAr: 'الطريقة الذكية',
        services: ['MAINTENANCE', 'PARTS'],
      } as any);

      expect(prisma.banner.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eyebrowAr: 'الطريقة الذكية',
          services: ['MAINTENANCE', 'PARTS'],
        }),
      });
    });
  });

  describe('findAll', () => {
    it('filters to active banners when activeOnly=true', async () => {
      prisma.banner.findMany.mockResolvedValue([]);
      await service.findAll(true);
      expect(prisma.banner.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      });
    });

    it('returns all banners by default', async () => {
      prisma.banner.findMany.mockResolvedValue([]);
      await service.findAll();
      expect(prisma.banner.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException for unknown id', async () => {
      prisma.banner.findUnique.mockResolvedValue(null);
      await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    it('404s before attempting the update', async () => {
      prisma.banner.findUnique.mockResolvedValue(null);
      await expect(service.update('nope', { title: 'x' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.banner.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes and returns a confirmation message', async () => {
      prisma.banner.findUnique.mockResolvedValue({ id: 'b1' });
      prisma.banner.delete.mockResolvedValue({ id: 'b1' });

      await expect(service.remove('b1')).resolves.toEqual({
        message: 'Banner deleted successfully',
      });
      expect(prisma.banner.delete).toHaveBeenCalledWith({ where: { id: 'b1' } });
    });
  });
});
