import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CabinStandardCatalogService } from './cabin-standard-catalog.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinStandardCatalogService', () => {
  let service: CabinStandardCatalogService;
  let prisma: MockPrisma;

  const manufacturerId = 'mfg-1';

  const wallGroup = {
    id: 'g-wall',
    code: 'WALL_MATERIAL',
    name: 'Wall material',
    nameAr: 'خامة الحوائط',
    pricingBasis: 'PER_SQM_WALL',
    selectionMode: 'SINGLE',
    isRequired: true,
    isActive: true,
    sortOrder: 1,
    options: [
      { id: 'o-1', groupId: 'g-wall', name: 'Stainless', isActive: true, sortOrder: 1 },
      { id: 'o-2', groupId: 'g-wall', name: 'Gold Mirror', isActive: true, sortOrder: 2 },
      { id: 'o-3', groupId: 'g-wall', name: 'Oak Veneer', isActive: true, sortOrder: 3 },
    ],
  };

  beforeEach(async () => {
    prisma = createMockPrisma([
      'cabinOptionGroup',
      'cabinOption',
      'cabinModel',
      'cabinModelOption',
      'cabinManufacturerOptionPrice',
      'cabinDesignSelection',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [CabinStandardCatalogService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CabinStandardCatalogService);
    jest.clearAllMocks();

    prisma.cabinOptionGroup.findMany.mockResolvedValue([wallGroup]);
    prisma.cabinOptionGroup.findUnique.mockResolvedValue(wallGroup);
    prisma.cabinOptionGroup.update.mockImplementation(({ data }: any) => ({ ...wallGroup, ...data }));
    prisma.cabinOption.findMany.mockResolvedValue(wallGroup.options);
    prisma.cabinOption.findUnique.mockResolvedValue(wallGroup.options[0]);
    prisma.cabinManufacturerOptionPrice.findMany.mockResolvedValue([]);
    prisma.cabinManufacturerOptionPrice.count.mockResolvedValue(0);
    prisma.cabinManufacturerOptionPrice.upsert.mockImplementation(({ create }: any) => create);
    prisma.cabinModelOption.count.mockResolvedValue(0);
    prisma.cabinDesignSelection.count.mockResolvedValue(0);
  });

  // ───────────────────────── price book ─────────────────────────

  describe('getPriceBook', () => {
    it('lists every standard option, including ones this manufacturer has not priced', async () => {
      prisma.cabinManufacturerOptionPrice.findMany.mockResolvedValue([
        { optionId: 'o-1', price: 1850, isOffered: true, leadTimeDaysDelta: 0 },
      ]);

      const book = await service.getPriceBook(manufacturerId);

      expect(book.groups[0].options.map((o: any) => o.optionId)).toEqual(['o-1', 'o-2', 'o-3']);
    });

    it('merges the manufacturer own price onto the option', async () => {
      prisma.cabinManufacturerOptionPrice.findMany.mockResolvedValue([
        { optionId: 'o-1', price: 1850, isOffered: true, leadTimeDaysDelta: 3 },
      ]);

      const book = await service.getPriceBook(manufacturerId);
      const priced = book.groups[0].options.find((o: any) => o.optionId === 'o-1');

      expect(priced).toMatchObject({ price: 1850, isOffered: true, leadTimeDaysDelta: 3 });
    });

    it('marks an unpriced option as not offered so the gap is visible', async () => {
      const book = await service.getPriceBook(manufacturerId);
      const unpriced = book.groups[0].options.find((o: any) => o.optionId === 'o-2');

      expect(unpriced).toMatchObject({ price: null, isOffered: false });
    });

    it('reports coverage per group, because an unpriced option silently costs orders', async () => {
      prisma.cabinManufacturerOptionPrice.findMany.mockResolvedValue([
        { optionId: 'o-1', price: 1850, isOffered: true, leadTimeDaysDelta: 0 },
        { optionId: 'o-2', price: 3200, isOffered: true, leadTimeDaysDelta: 0 },
      ]);

      const book = await service.getPriceBook(manufacturerId);

      expect(book.groups[0]).toMatchObject({ pricedCount: 2, totalCount: 3 });
    });

    it('does not count an option the manufacturer switched off as covered', async () => {
      prisma.cabinManufacturerOptionPrice.findMany.mockResolvedValue([
        { optionId: 'o-1', price: 1850, isOffered: false, leadTimeDaysDelta: 0 },
      ]);

      const book = await service.getPriceBook(manufacturerId);

      expect(book.groups[0].pricedCount).toBe(0);
    });

    it('surfaces the pricing basis so the UI can label the unit', async () => {
      const book = await service.getPriceBook(manufacturerId);
      expect(book.groups[0].pricingBasis).toBe('PER_SQM_WALL');
    });
  });

  describe('savePrices', () => {
    it('upserts a price against the manufacturer own book', async () => {
      await service.savePrices(manufacturerId, {
        prices: [{ optionId: 'o-1', price: 1850 }],
      });

      expect(prisma.cabinManufacturerOptionPrice.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { manufacturerId_optionId: { manufacturerId, optionId: 'o-1' } },
        }),
      );
    });

    it('refuses an option id that is not a real active standard option', async () => {
      prisma.cabinOption.findMany.mockResolvedValue([]);

      await expect(
        service.savePrices(manufacturerId, { prices: [{ optionId: 'o-ghost', price: 10 }] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses a negative price', async () => {
      await expect(
        service.savePrices(manufacturerId, { prices: [{ optionId: 'o-1', price: -5 }] }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── admin guards ─────────────────────────

  describe('updateGroup', () => {
    it('refuses to change the pricing basis once manufacturers have priced the group', async () => {
      prisma.cabinManufacturerOptionPrice.count.mockResolvedValue(7);

      await expect(
        service.updateGroup(wallGroup.id, { pricingBasis: 'FLAT' as any }),
      ).rejects.toThrow(BadRequestException);
    });

    it('explains that existing prices would change meaning', async () => {
      prisma.cabinManufacturerOptionPrice.count.mockResolvedValue(7);

      await expect(
        service.updateGroup(wallGroup.id, { pricingBasis: 'FLAT' as any }),
      ).rejects.toThrow(/7/);
    });

    it('allows the pricing basis to change while no price references the group', async () => {
      await expect(
        service.updateGroup(wallGroup.id, { pricingBasis: 'FLAT' as any }),
      ).resolves.toBeDefined();
    });

    it('allows unrelated edits even when prices exist', async () => {
      prisma.cabinManufacturerOptionPrice.count.mockResolvedValue(7);

      await expect(service.updateGroup(wallGroup.id, { name: 'Walls' })).resolves.toBeDefined();
    });

    it('rejects an unknown group', async () => {
      prisma.cabinOptionGroup.findUnique.mockResolvedValue(null);
      await expect(service.updateGroup('nope', { name: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteOption', () => {
    it('refuses to delete an option a standard model still uses', async () => {
      prisma.cabinModelOption.count.mockResolvedValue(1);
      await expect(service.deleteOption('o-1')).rejects.toThrow(BadRequestException);
    });

    it('refuses to delete an option a saved design still selects', async () => {
      prisma.cabinDesignSelection.count.mockResolvedValue(2);
      await expect(service.deleteOption('o-1')).rejects.toThrow(BadRequestException);
    });

    it('points the admin at deactivation instead', async () => {
      prisma.cabinDesignSelection.count.mockResolvedValue(2);
      await expect(service.deleteOption('o-1')).rejects.toThrow(/deactivat/i);
    });

    it('deletes an option nothing references', async () => {
      await service.deleteOption('o-1');
      expect(prisma.cabinOption.delete).toHaveBeenCalledWith({ where: { id: 'o-1' } });
    });
  });

  // ───────────────────────── public catalog ─────────────────────────

  describe('getPublicCatalog', () => {
    it('hides inactive options from customers', async () => {
      await service.getPublicCatalog();
      const { where } = prisma.cabinOptionGroup.findMany.mock.calls[0][0];
      expect(where).toMatchObject({ isActive: true });
      expect(where.options.some).toMatchObject({ isActive: true });
    });
  });
});
