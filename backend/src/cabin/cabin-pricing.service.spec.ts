import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CabinPricingService } from './cabin-pricing.service';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from '../commissions/commission.service';
import { CabinWall } from './dto/cabin-design.dto';

describe('CabinPricingService', () => {
  let service: CabinPricingService;

  const manufacturerId = 'mfg-1';

  const mockPrisma = {
    traderProfile: { findUnique: jest.fn() },
    cabinPricingProfile: { findUnique: jest.fn() },
    cabinMaterial: { findFirst: jest.fn() },
    cabinFloorOption: { findFirst: jest.fn() },
    cabinDoorStyle: { findFirst: jest.fn() },
  };

  const mockCommission = {
    calculateCommissionRate: jest.fn().mockResolvedValue(5),
    calculateCommissionRateForType: jest.fn().mockResolvedValue(5),
  };

  const pricingProfile = {
    manufacturerId,
    currency: 'EGP',
    basePrice: 8000,
    pricePerCubicMeter: 1500,
    pricePerExtraDoor: 1200,
    minWidthMm: 900,
    maxWidthMm: 2400,
    minDepthMm: 900,
    maxDepthMm: 2400,
    minHeightMm: 2100,
    maxHeightMm: 2800,
    isActive: true,
  };

  const baseDesign = {
    widthMm: 1400,
    depthMm: 1100,
    heightMm: 2300,
    wallMaterialId: 'wall-1',
    ceilingMaterialId: 'ceil-1',
    floorOptionId: 'floor-1',
    doorStyleId: 'door-1',
    doorPlacements: [{ wall: CabinWall.FRONT, offsetMm: 400, widthMm: 900 }],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CabinPricingService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CommissionService, useValue: mockCommission },
      ],
    }).compile();
    service = module.get(CabinPricingService);
    jest.clearAllMocks();

    mockPrisma.traderProfile.findUnique.mockResolvedValue({
      id: manufacturerId,
      isCabinManufacturer: true,
      isActive: true,
    });
    mockPrisma.cabinPricingProfile.findUnique.mockResolvedValue(pricingProfile);
    mockPrisma.cabinMaterial.findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(
        where.kind === 'WALL'
          ? { id: 'wall-1', name: 'Oak', nameAr: null, priceModifier: 1200, pricePerSqM: 1400 }
          : { id: 'ceil-1', name: 'LED', nameAr: null, priceModifier: 1500, pricePerSqM: 800 },
      ),
    );
    mockPrisma.cabinFloorOption.findFirst.mockResolvedValue({
      id: 'floor-1', name: 'Carrara', nameAr: null, priceModifier: 0, pricePerSqM: 2200, isMarble: true,
    });
    mockPrisma.cabinDoorStyle.findFirst.mockResolvedValue({
      id: 'door-1', name: 'Center', nameAr: null, priceModifier: 0,
    });
    mockCommission.calculateCommissionRate.mockResolvedValue(5);
    mockCommission.calculateCommissionRateForType.mockResolvedValue(5);
  });

  it('computes the authoritative price from the manufacturer catalog', async () => {
    const q = await service.quote(manufacturerId, baseDesign as any);
    // W=1.4 D=1.1 H=2.3 -> vol=3.542 floorArea=1.54 wallArea=11.5
    expect(q.breakdown.base).toBe(13313); // 8000 + 1500*3.542
    expect(q.breakdown.wall).toBe(17300); // 1200 + 1400*11.5
    expect(q.breakdown.ceiling).toBe(2732); // 1500 + 800*1.54
    expect(q.breakdown.floor).toBe(3388); // 0 + 2200*1.54
    expect(q.manufacturerPrice).toBe(36733);
    expect(q.platformMarkup).toBe(1836.65); // 5%
    expect(q.total).toBe(38569.65);
    expect(q.currency).toBe('EGP');
  });

  it('charges per-extra-door beyond the first', async () => {
    const q = await service.quote(manufacturerId, {
      ...baseDesign,
      doorPlacements: [
        { wall: CabinWall.FRONT, offsetMm: 200, widthMm: 800 },
        { wall: CabinWall.BACK, offsetMm: 200, widthMm: 800 },
      ],
    } as any);
    // one extra door -> +1200
    expect(q.breakdown.doors).toBe(1200);
  });

  it('rejects dimensions outside the manufacturer bounds', async () => {
    await expect(
      service.quote(manufacturerId, { ...baseDesign, widthMm: 100 } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('requires at least one door', async () => {
    await expect(
      service.quote(manufacturerId, { ...baseDesign, doorPlacements: [] } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a selection that is not the manufacturer’s', async () => {
    mockPrisma.cabinFloorOption.findFirst.mockResolvedValue(null);
    await expect(service.quote(manufacturerId, baseDesign as any)).rejects.toThrow(BadRequestException);
  });

  it('404s for a non-cabin manufacturer', async () => {
    mockPrisma.traderProfile.findUnique.mockResolvedValue({ id: manufacturerId, isCabinManufacturer: false, isActive: true });
    await expect(service.quote(manufacturerId, baseDesign as any)).rejects.toThrow(NotFoundException);
  });

  // ── gap coverage ──

  it('400s when the manufacturer has no active pricing profile', async () => {
    mockPrisma.cabinPricingProfile.findUnique.mockResolvedValue({ ...pricingProfile, isActive: false });
    await expect(service.quote(manufacturerId, baseDesign as any)).rejects.toThrow(BadRequestException);

    mockPrisma.cabinPricingProfile.findUnique.mockResolvedValue(null);
    await expect(service.quote(manufacturerId, baseDesign as any)).rejects.toThrow(BadRequestException);
  });

  it('treats unselected (null) materials as zero cost, not an error', async () => {
    const q = await service.quote(manufacturerId, {
      ...baseDesign,
      wallMaterialId: undefined,
      ceilingMaterialId: undefined,
      floorOptionId: undefined,
      doorStyleId: undefined,
    } as any);
    expect(q.breakdown.wall).toBe(0);
    expect(q.breakdown.ceiling).toBe(0);
    expect(q.breakdown.floor).toBe(0);
    expect(q.breakdown.doors).toBe(0);
    // only the base line remains
    expect(q.manufacturerPrice).toBe(q.breakdown.base);
  });

  it('scales door-style cost per door AND charges per extra door (snapshots doorCount)', async () => {
    mockPrisma.cabinDoorStyle.findFirst.mockResolvedValue({
      id: 'door-1', name: 'Center', nameAr: null, priceModifier: 300,
    });
    const q = await service.quote(manufacturerId, {
      ...baseDesign,
      doorPlacements: [
        { wall: CabinWall.FRONT, offsetMm: 200, widthMm: 800 },
        { wall: CabinWall.BACK, offsetMm: 200, widthMm: 800 },
        { wall: CabinWall.LEFT, offsetMm: 200, widthMm: 800 },
      ],
    } as any);
    // 3 doors * 300 (style) + 2 extra * 1200 (profile) = 900 + 2400 = 3300
    expect(q.breakdown.doors).toBe(3300);
    expect(q.doorCount).toBe(3);
  });

  it('derives the cabin commission rate from the trader and applies it to the markup', async () => {
    mockCommission.calculateCommissionRateForType.mockResolvedValue(10);
    const q = await service.quote(manufacturerId, baseDesign as any);
    expect(mockCommission.calculateCommissionRateForType).toHaveBeenCalledWith(
      manufacturerId,
      'CABIN',
    );
    expect(q.commissionRate).toBe(10);
    // manufacturerPrice 36733 * 10% = 3673.30
    expect(q.platformMarkup).toBe(3673.3);
    expect(q.total).toBe(40406.3);
  });
});
