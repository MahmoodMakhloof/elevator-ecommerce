import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CabinDesignsService } from './cabin-designs.service';
import { CabinPricingService } from './cabin-pricing.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinDesignsService', () => {
  let service: CabinDesignsService;
  let prisma: MockPrisma;
  const pricing = { quote: jest.fn() };

  const userId = 'user-1';
  const manufacturerId = 'mfg-1';

  const baseDto = {
    manufacturerId,
    widthMm: 1500,
    depthMm: 1000,
    heightMm: 2000,
    wallMaterialId: 'wall-1',
    doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
  };

  beforeEach(async () => {
    prisma = createMockPrisma(['traderProfile', 'cabinDesign']);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CabinDesignsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CabinPricingService, useValue: pricing },
      ],
    }).compile();
    service = module.get(CabinDesignsService);
    jest.clearAllMocks();
  });

  describe('createDesign', () => {
    it('rejects an unknown / non-cabin manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.createDesign(userId, baseDto as any)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.cabinDesign.create).not.toHaveBeenCalled();
    });

    it('stores a DRAFT owned by the caller with the server-side estimate', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: manufacturerId });
      pricing.quote.mockResolvedValue({ total: 21883.75 });
      prisma.cabinDesign.create.mockImplementation(({ data }: any) => ({ id: 'd1', ...data }));

      const out = await service.createDesign(userId, baseDto as any);
      expect(out.userId).toBe(userId);
      expect(out.status).toBe('DRAFT');
      expect(out.estimatedPrice).toBe(21883.75);
      // userId comes from the auth context, never the body
      expect(prisma.cabinDesign.create.mock.calls[0][0].data.userId).toBe(userId);
    });

    it('falls back to estimate 0 when the design is not yet quotable', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: manufacturerId });
      pricing.quote.mockRejectedValue(new BadRequestException('incomplete'));
      prisma.cabinDesign.create.mockImplementation(({ data }: any) => ({ id: 'd1', ...data }));

      const out = await service.createDesign(userId, baseDto as any);
      expect(out.estimatedPrice).toBe(0);
    });
  });

  describe('getMyDesign (IDOR)', () => {
    it('404s when the design belongs to another user', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ id: 'd1', userId: 'someone-else' });
      await expect(service.getMyDesign(userId, 'd1')).rejects.toThrow(NotFoundException);
    });

    it('returns the design for its owner', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ id: 'd1', userId });
      expect(await service.getMyDesign(userId, 'd1')).toMatchObject({ id: 'd1' });
    });
  });

  describe('updateDesign', () => {
    it('404s on cross-user update (IDOR)', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ id: 'd1', userId: 'other' });
      await expect(
        service.updateDesign(userId, 'd1', { widthMm: 1600 }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.cabinDesign.update).not.toHaveBeenCalled();
    });

    it('rejects editing a non-DRAFT design', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({
        id: 'd1',
        userId,
        status: 'SUBMITTED',
        manufacturerId,
      });
      await expect(
        service.updateDesign(userId, 'd1', { widthMm: 1600 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('re-estimates from the merged design and persists the new price', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({
        id: 'd1',
        userId,
        status: 'DRAFT',
        manufacturerId,
        widthMm: 1500,
        depthMm: 1000,
        heightMm: 2000,
        wallMaterialId: 'wall-1',
        ceilingMaterialId: null,
        floorOptionId: null,
        doorStyleId: null,
        doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
      });
      pricing.quote.mockResolvedValue({ total: 30000 });
      prisma.cabinDesign.update.mockImplementation(({ data }: any) => ({ id: 'd1', ...data }));

      const out = await service.updateDesign(userId, 'd1', { widthMm: 2000 });
      // estimate recomputed against the merged (new width) design
      expect(pricing.quote.mock.calls[0][1].widthMm).toBe(2000);
      expect(out.estimatedPrice).toBe(30000);
    });
  });

  describe('deleteDesign', () => {
    it('404s on cross-user delete (IDOR)', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ id: 'd1', userId: 'other' });
      await expect(service.deleteDesign(userId, 'd1')).rejects.toThrow(NotFoundException);
      expect(prisma.cabinDesign.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting a non-DRAFT design', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ id: 'd1', userId, status: 'SUBMITTED' });
      await expect(service.deleteDesign(userId, 'd1')).rejects.toThrow(BadRequestException);
    });

    it('deletes a DRAFT owned by the caller', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ id: 'd1', userId, status: 'DRAFT' });
      prisma.cabinDesign.delete.mockResolvedValue({ id: 'd1' });
      expect(await service.deleteDesign(userId, 'd1')).toEqual({ message: 'Design deleted' });
    });
  });
});
