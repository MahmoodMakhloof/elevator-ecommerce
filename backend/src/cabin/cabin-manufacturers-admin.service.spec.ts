import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { TradersService } from '../traders/traders.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinManufacturersAdminService', () => {
  let service: CabinManufacturersAdminService;
  let prisma: MockPrisma;
  const authService = { registerCabinManufacturer: jest.fn() };
  const tradersService = { updateByAdmin: jest.fn() };

  const row = {
    id: 'mfg-1',
    companyName: 'Cabin Co',
    companySlug: 'cabin-co',
    city: 'Cairo',
    governorate: 'Cairo',
    isActive: true,
    isVerified: false,
    createdAt: new Date('2026-01-01'),
    user: { id: 'u-1', name: 'Owner', email: 'owner@example.com', phone: '0100' },
    cabinPricingProfile: { isActive: true },
    _count: { cabinMaterials: 3, cabinFloorOptions: 1, cabinDoorStyles: 2, cabinOrders: 0 },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = createMockPrisma([
      'traderProfile',
      'cabinMaterial',
      'cabinFloorOption',
      'cabinDoorStyle',
      'cabinPricingProfile',
      'cabinOrder',
      'cabinDesign',
      'user',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CabinManufacturersAdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: authService },
        { provide: TradersService, useValue: tradersService },
      ],
    }).compile();
    service = module.get(CabinManufacturersAdminService);
  });

  describe('list', () => {
    it('includes inactive and unverified factories and computes visibility', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([row]);

      const result = await service.list();

      const arg = prisma.traderProfile.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({ isCabinManufacturer: true });
      expect(result[0]).toMatchObject({
        id: 'mfg-1',
        hasPricing: true,
        publiclyVisible: false,
        visibilityBlockers: ['not verified'],
        counts: { materials: 3, floorOptions: 1, doorStyles: 2, orders: 0 },
      });
    });

    it('searches company name and account email', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([]);

      await service.list('cairo');

      const arg = prisma.traderProfile.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({
        isCabinManufacturer: true,
        OR: [
          { companyName: { contains: 'cairo' } },
          { user: { email: { contains: 'cairo' } } },
        ],
      });
    });
  });

  describe('getOne', () => {
    it('404s when the id is not a cabin manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.getOne('trader-1')).rejects.toThrow(NotFoundException);
    });

    it('returns catalog, pricing and recent orders', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({
        ...row,
        cabinMaterials: [{ id: 'mat-1' }],
        cabinFloorOptions: [{ id: 'floor-1' }],
        cabinDoorStyles: [{ id: 'door-1' }],
        cabinOrders: [{ id: 'order-1' }],
      });

      const result = await service.getOne('mfg-1');

      expect(result.catalog).toEqual({
        materials: [{ id: 'mat-1' }],
        floorOptions: [{ id: 'floor-1' }],
        doorStyles: [{ id: 'door-1' }],
      });
      expect(result.recentOrders).toEqual([{ id: 'order-1' }]);
      expect(result.pricing).toEqual({ isActive: true });
      expect(result.visibilityBlockers).toEqual(['not verified']);
    });
  });
});
