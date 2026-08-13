import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { CabinCatalogService } from './cabin-catalog.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinCatalogService', () => {
  let service: CabinCatalogService;
  let prisma: MockPrisma;

  const manufacturerId = 'mfg-1';

  beforeEach(async () => {
    prisma = createMockPrisma([
      'traderProfile',
      'cabinMaterial',
      'cabinFloorOption',
      'cabinDoorStyle',
      'cabinPricingProfile',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [CabinCatalogService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CabinCatalogService);
  });

  describe('public reads', () => {
    it('listManufacturers only lists verified, priced, active factories', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([{ id: manufacturerId }]);
      await service.listManufacturers();
      const arg = prisma.traderProfile.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({
        isCabinManufacturer: true,
        isActive: true,
        isVerified: true,
        cabinPricingProfile: { is: { isActive: true } },
      });
      expect(arg.orderBy).toEqual({ rating: 'desc' });
    });

    it('getManufacturer applies the same public filter', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: manufacturerId });
      await service.getManufacturer(manufacturerId);
      const arg = prisma.traderProfile.findFirst.mock.calls[0][0];
      expect(arg.where).toEqual({
        id: manufacturerId,
        isCabinManufacturer: true,
        isActive: true,
        isVerified: true,
        cabinPricingProfile: { is: { isActive: true } },
      });
    });

    it('getManufacturer 404s when not an active cabin manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.getManufacturer(manufacturerId)).rejects.toThrow(NotFoundException);
    });

    it('getCatalog splits WALL/CEILING materials and 404s for unknown manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.getCatalog(manufacturerId)).rejects.toThrow(NotFoundException);

      prisma.traderProfile.findFirst.mockResolvedValue({ id: manufacturerId });
      prisma.cabinMaterial.findMany.mockResolvedValue([
        { id: 'w1', kind: 'WALL' },
        { id: 'c1', kind: 'CEILING' },
      ]);
      prisma.cabinFloorOption.findMany.mockResolvedValue([{ id: 'f1' }]);
      prisma.cabinDoorStyle.findMany.mockResolvedValue([{ id: 'd1' }]);
      prisma.cabinPricingProfile.findUnique.mockResolvedValue({ basePrice: 1 });

      const out = await service.getCatalog(manufacturerId);
      expect(out.wallMaterials.map((m) => m.id)).toEqual(['w1']);
      expect(out.ceilingMaterials.map((m) => m.id)).toEqual(['c1']);
      expect(out.floorOptions).toHaveLength(1);
      expect(out.doorStyles).toHaveLength(1);
      // Catalog reads are restricted to active rows
      expect(prisma.cabinMaterial.findMany.mock.calls[0][0].where).toMatchObject({
        manufacturerId,
        isActive: true,
      });
    });
  });

  describe('manufacturer-scoped CRUD', () => {
    it('createMaterial injects the caller manufacturerId (cannot be spoofed)', async () => {
      prisma.cabinMaterial.create.mockResolvedValue({ id: 'm1' });
      await service.createMaterial(manufacturerId, { kind: 'WALL', name: 'Oak' } as any);
      expect(prisma.cabinMaterial.create).toHaveBeenCalledWith({
        data: { kind: 'WALL', name: 'Oak', manufacturerId },
      });
    });

    it('updateMaterial 404s when the row is not owned by the caller', async () => {
      prisma.cabinMaterial.findFirst.mockResolvedValue(null); // ownership check fails
      await expect(
        service.updateMaterial(manufacturerId, 'other-id', { priceModifier: 1 }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.cabinMaterial.update).not.toHaveBeenCalled();
    });

    it('updateMaterial scopes the ownership check by manufacturerId', async () => {
      prisma.cabinMaterial.findFirst.mockResolvedValue({ id: 'm1' });
      prisma.cabinMaterial.update.mockResolvedValue({ id: 'm1' });
      await service.updateMaterial(manufacturerId, 'm1', { priceModifier: 5 });
      expect(prisma.cabinMaterial.findFirst).toHaveBeenCalledWith({
        where: { id: 'm1', manufacturerId },
        select: { id: true },
      });
      expect(prisma.cabinMaterial.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: { priceModifier: 5 },
      });
    });

    it('deleteFloor 404s when not owned, otherwise deletes', async () => {
      prisma.cabinFloorOption.findFirst.mockResolvedValue(null);
      await expect(service.deleteFloor(manufacturerId, 'f1')).rejects.toThrow(NotFoundException);

      prisma.cabinFloorOption.findFirst.mockResolvedValue({ id: 'f1' });
      prisma.cabinFloorOption.delete.mockResolvedValue({ id: 'f1' });
      const res = await service.deleteFloor(manufacturerId, 'f1');
      expect(res).toEqual({ message: 'Floor option deleted' });
    });

    it('deleteDoorStyle 404s when not owned', async () => {
      prisma.cabinDoorStyle.findFirst.mockResolvedValue(null);
      await expect(service.deleteDoorStyle(manufacturerId, 'd1')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.cabinDoorStyle.delete).not.toHaveBeenCalled();
    });

    it('upsertPricing keys on manufacturerId and injects it on create', async () => {
      prisma.cabinPricingProfile.upsert.mockResolvedValue({ id: 'p1' });
      await service.upsertPricing(manufacturerId, { basePrice: 1000 });
      expect(prisma.cabinPricingProfile.upsert).toHaveBeenCalledWith({
        where: { manufacturerId },
        update: { basePrice: 1000 },
        create: { basePrice: 1000, manufacturerId },
      });
    });
  });
});
