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

  describe('create', () => {
    it('delegates to the register flow and never returns the token', async () => {
      authService.registerCabinManufacturer.mockResolvedValue({
        user: { id: 'u-1', email: 'owner@example.com' },
        traderProfile: { id: 'mfg-1' },
        token: 'a.jwt.value',
      });

      const dto = {
        name: 'Owner',
        email: 'owner@example.com',
        password: 'password123',
        phone: '0100',
        companyName: 'Cabin Co',
      } as any;

      const result = await service.create(dto);

      expect(authService.registerCabinManufacturer).toHaveBeenCalledWith(dto);
      expect(result).toEqual({
        user: { id: 'u-1', email: 'owner@example.com' },
        traderProfile: { id: 'mfg-1' },
      });
      expect((result as any).token).toBeUndefined();
    });
  });

  describe('update', () => {
    it('404s when the id is not a cabin manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.update('trader-1', { isActive: false })).rejects.toThrow(
        NotFoundException,
      );
      expect(tradersService.updateByAdmin).not.toHaveBeenCalled();
    });

    it('delegates to the trader admin update', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 'mfg-1', userId: 'u-1' });
      tradersService.updateByAdmin.mockResolvedValue({ id: 'mfg-1', isVerified: true });

      await service.update('mfg-1', { isVerified: true });

      expect(tradersService.updateByAdmin).toHaveBeenCalledWith('mfg-1', { isVerified: true });
    });
  });

  describe('remove', () => {
    it('refuses to delete a factory that has orders or designs', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 'mfg-1', userId: 'u-1' });
      prisma.cabinOrder.count.mockResolvedValue(2);
      prisma.cabinDesign.count.mockResolvedValue(1);

      await expect(service.remove('mfg-1')).rejects.toThrow(ConflictException);
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('deletes the account when nothing references it', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 'mfg-1', userId: 'u-1' });
      prisma.cabinOrder.count.mockResolvedValue(0);
      prisma.cabinDesign.count.mockResolvedValue(0);
      prisma.user.delete.mockResolvedValue({ id: 'u-1' });

      const result = await service.remove('mfg-1');

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
      expect(result).toEqual({ deleted: true });
    });
  });
});
