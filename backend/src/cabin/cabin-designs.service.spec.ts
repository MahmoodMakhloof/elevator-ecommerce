import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CabinDesignsService, designName } from './cabin-designs.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinDesignsService (standard catalog)', () => {
  let service: CabinDesignsService;
  let prisma: MockPrisma;

  const userId = 'user-1';
  const designId = 'design-1';

  const doorPlacements = [{ wall: 'FRONT', offsetMm: 250, widthMm: 900 }];

  const design = (over: Partial<any> = {}) => ({
    id: designId,
    userId,
    manufacturerId: null,
    modelId: null,
    widthMm: 1400,
    depthMm: 1100,
    heightMm: 2300,
    doorPlacements,
    estimatedPrice: 0,
    status: 'DRAFT',
    selections: [
      { groupId: 'g-wall', optionId: 'o-wall' },
      { groupId: 'g-floor', optionId: 'o-floor' },
    ],
    ...over,
  });

  const quote = {
    currency: 'EGP',
    total: 23507.12,
    platformMarkup: 904.12,
    commissionRate: 4,
    baseAmount: 13313,
    lines: [],
    estimatedLeadTimeDays: 14,
    chain: [
      { manufacturerId: 'A', cost: 22603, score: 0.91, attemptOrder: 1 },
      { manufacturerId: 'B', cost: 22603, score: 0.84, attemptOrder: 2 },
    ],
    hasFallback: true,
    dimensions: { widthMm: 1400, depthMm: 1100, heightMm: 2300 },
    doorCount: 1,
  };

  const marketPricing = {
    quote: jest.fn().mockResolvedValue(quote),
    toPublicQuote: jest.fn().mockReturnValue({ total: quote.total }),
  };

  beforeEach(async () => {
    prisma = createMockPrisma(['cabinDesign', 'cabinDesignSelection', 'cabinModel', 'cabinOption']);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CabinDesignsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CabinMarketPricingService, useValue: marketPricing },
      ],
    }).compile();
    service = module.get(CabinDesignsService);
    jest.clearAllMocks();
    marketPricing.quote.mockResolvedValue(quote);

    prisma.cabinDesign.create.mockImplementation(({ data }: any) => ({ id: designId, ...data }));
    prisma.cabinDesign.findUnique.mockResolvedValue(design());
    prisma.cabinDesign.update.mockImplementation(({ data }: any) => ({ ...design(), ...data }));
    prisma.cabinDesignSelection.deleteMany.mockResolvedValue({ count: 0 });
    prisma.cabinDesignSelection.createMany.mockResolvedValue({ count: 2 });
    prisma.cabinOption.findMany.mockResolvedValue([
      { id: 'o-wall', groupId: 'g-wall' },
      { id: 'o-floor', groupId: 'g-floor' },
    ]);
    prisma.cabinModel.findFirst.mockResolvedValue(null);
  });

  describe('createDesign', () => {
    const dto = {
      widthMm: 1400,
      depthMm: 1100,
      heightMm: 2300,
      doorPlacements,
      optionIds: ['o-wall', 'o-floor'],
    } as any;

    it('never records a manufacturer — the chain decides that later', async () => {
      await service.createDesign(userId, dto);
      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.manufacturerId).toBeUndefined();
    });

    it('stores each selection with the group it belongs to', async () => {
      await service.createDesign(userId, dto);
      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.selections.create).toEqual([
        { groupId: 'g-wall', optionId: 'o-wall' },
        { groupId: 'g-floor', optionId: 'o-floor' },
      ]);
    });

    it('rejects an option id that is not in the standard catalog', async () => {
      prisma.cabinOption.findMany.mockResolvedValue([{ id: 'o-wall', groupId: 'g-wall' }]);
      await expect(service.createDesign(userId, dto)).rejects.toThrow(BadRequestException);
    });

    it('records the market estimate so the customer sees a live price', async () => {
      await service.createDesign(userId, dto);
      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.estimatedPrice).toBe(23507.12);
    });

    it('keeps an incomplete draft saveable by falling back to a zero estimate', async () => {
      marketPricing.quote.mockRejectedValue(new BadRequestException('Wall material is required'));
      await service.createDesign(userId, dto);
      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.estimatedPrice).toBe(0);
    });

    it('starts from a standard model default when one is given', async () => {
      prisma.cabinModel.findFirst.mockResolvedValue({
        id: 'model-1',
        widthMm: 1000,
        depthMm: 1300,
        heightMm: 2200,
        defaultDoorPlacements: [{ wall: 'FRONT', offsetMm: 50, widthMm: 800 }],
        modelOptions: [{ optionId: 'o-wall' }, { optionId: 'o-floor' }],
      });

      await service.createDesign(userId, { modelId: 'model-1' } as any);

      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data).toMatchObject({ modelId: 'model-1', widthMm: 1000, depthMm: 1300, heightMm: 2200 });
    });

    it('lets an explicit dimension override the model default', async () => {
      prisma.cabinModel.findFirst.mockResolvedValue({
        id: 'model-1',
        widthMm: 1000,
        depthMm: 1300,
        heightMm: 2200,
        defaultDoorPlacements: [{ wall: 'FRONT', offsetMm: 50, widthMm: 800 }],
        modelOptions: [{ optionId: 'o-wall' }, { optionId: 'o-floor' }],
      });

      await service.createDesign(userId, { modelId: 'model-1', widthMm: 1600 } as any);

      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.widthMm).toBe(1600);
    });

    it('rejects an unknown or inactive model', async () => {
      await expect(service.createDesign(userId, { modelId: 'ghost' } as any)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('control panel placement', () => {
    const dto = {
      widthMm: 1400,
      depthMm: 1100,
      heightMm: 2300,
      doorPlacements,
      optionIds: ['o-wall', 'o-floor'],
    } as any;

    it('stores the spot the customer chose', async () => {
      await service.createDesign(userId, { ...dto, copPlacement: { wall: 'LEFT', offsetMm: 400 } });
      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.copPlacement).toEqual({ wall: 'LEFT', offsetMm: 400 });
    });

    it('places it by the door when the customer sent none', async () => {
      await service.createDesign(userId, dto);
      const { data } = prisma.cabinDesign.create.mock.calls[0][0];
      expect(data.copPlacement).toEqual(expect.objectContaining({ wall: expect.any(String) }));
    });

    it('refuses a panel inside a door, since the factory would cut the wrong panel', async () => {
      await expect(
        service.createDesign(userId, { ...dto, copPlacement: { wall: 'FRONT', offsetMm: 500 } }),
      ).rejects.toThrow(/overlaps a door/);
    });

    it('re-seats a stored panel that a moved door now covers', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(
        design({ copPlacement: { wall: 'LEFT', offsetMm: 400 } }),
      );
      await service.updateDesign(userId, designId, {
        doorPlacements: [{ wall: 'LEFT', offsetMm: 100, widthMm: 900 }],
      } as any);
      const { data } = prisma.cabinDesign.update.mock.calls[0][0];
      expect(data.copPlacement).not.toEqual({ wall: 'LEFT', offsetMm: 400 });
      expect(data.copPlacement).toBeTruthy();
    });

    it('leaves the panel alone on an edit that cannot affect it', async () => {
      await service.updateDesign(userId, designId, { optionIds: ['o-wall'] } as any);
      const { data } = prisma.cabinDesign.update.mock.calls[0][0];
      expect(data.copPlacement).toBeUndefined();
    });
  });

  describe('updateDesign', () => {
    it('replaces the selection set wholesale when new options are sent', async () => {
      await service.updateDesign(userId, designId, { optionIds: ['o-wall', 'o-floor'] } as any);

      expect(prisma.cabinDesignSelection.deleteMany).toHaveBeenCalledWith({
        where: { designId },
      });
      expect(prisma.cabinDesignSelection.createMany).toHaveBeenCalledWith({
        data: [
          { designId, groupId: 'g-wall', optionId: 'o-wall' },
          { designId, groupId: 'g-floor', optionId: 'o-floor' },
        ],
      });
    });

    it('leaves selections alone when the update does not mention them', async () => {
      await service.updateDesign(userId, designId, { widthMm: 1500 } as any);
      expect(prisma.cabinDesignSelection.deleteMany).not.toHaveBeenCalled();
    });

    it('refuses to edit a design already submitted', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(design({ status: 'SUBMITTED' }));
      await expect(service.updateDesign(userId, designId, { widthMm: 1500 } as any)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('refuses to edit someone else design', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(design({ userId: 'someone-else' }));
      await expect(service.updateDesign(userId, designId, { widthMm: 1500 } as any)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('re-prices against the market after an edit', async () => {
      await service.updateDesign(userId, designId, { widthMm: 1500 } as any);
      expect(marketPricing.quote).toHaveBeenCalledWith(
        expect.objectContaining({ widthMm: 1500, optionIds: ['o-wall', 'o-floor'] }),
      );
    });
  });

  // Ownership scoping — a design is private to the customer who drew it.
  describe('getMyDesign', () => {
    it('returns the design to its owner', async () => {
      await expect(service.getMyDesign(userId, designId)).resolves.toMatchObject({ id: designId });
    });

    it('404s when the design belongs to another user', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(design({ userId: 'someone-else' }));
      await expect(service.getMyDesign(userId, designId)).rejects.toThrow(NotFoundException);
    });

    it('404s when the design does not exist', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(null);
      await expect(service.getMyDesign(userId, designId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteDesign', () => {
    it('404s on a cross-user delete', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(design({ userId: 'someone-else' }));
      await expect(service.deleteDesign(userId, designId)).rejects.toThrow(NotFoundException);
    });

    it('refuses to delete a design already submitted', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(design({ status: 'SUBMITTED' }));
      await expect(service.deleteDesign(userId, designId)).rejects.toThrow(BadRequestException);
    });

    it('deletes the caller own draft', async () => {
      await service.deleteDesign(userId, designId);
      expect(prisma.cabinDesign.delete).toHaveBeenCalledWith({ where: { id: designId } });
    });
  });

  describe('design name', () => {
    it('trims, and stores a blank name as null', () => {
      expect(designName('  Tower A  ')).toBe('Tower A');
      expect(designName('')).toBeNull();
      expect(designName('   ')).toBeNull();
      expect(designName(null)).toBeNull();
      expect(designName(undefined)).toBeUndefined();
    });

    it('POST with name "" stores null', async () => {
      await service.createDesign(userId, { name: '', widthMm: 1400, depthMm: 1100, heightMm: 2300, doorPlacements, optionIds: ['o-wall', 'o-floor'] } as any);
      expect(prisma.cabinDesign.create.mock.calls[0][0].data.name).toBeNull();
    });

    it('PATCH with name "  " clears it to null; a PATCH without name leaves it', async () => {
      await service.updateDesign(userId, designId, { name: '  ' } as any);
      expect(prisma.cabinDesign.update.mock.calls[0][0].data.name).toBeNull();
      await service.updateDesign(userId, designId, { widthMm: 1400 } as any);
      expect(prisma.cabinDesign.update.mock.calls[1][0].data.name).toBeUndefined();
    });
  });

  describe('share', () => {
    it('assigns a token only while none is stored, and returns the stored one', async () => {
      prisma.cabinDesign.findUnique
        .mockResolvedValueOnce(design({ shareToken: null })) // ownership check
        .mockResolvedValueOnce({ shareToken: 'won-by-the-other-request' }); // re-read
      prisma.cabinDesign.updateMany.mockResolvedValue({ count: 0 }); // lost the race
      await expect(service.share(userId, designId)).resolves.toEqual({ token: 'won-by-the-other-request' });
      expect(prisma.cabinDesign.updateMany.mock.calls[0][0].where).toEqual({ id: designId, userId, shareToken: null });
      expect(prisma.cabinDesign.update).not.toHaveBeenCalled();
    });

    it('returns an existing token without writing', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValueOnce(design({ shareToken: 'tok' }));
      await expect(service.share(userId, designId)).resolves.toEqual({ token: 'tok' });
      expect(prisma.cabinDesign.updateMany).not.toHaveBeenCalled();
    });

    it('404s when the design was unshared/deleted before the re-read', async () => {
      prisma.cabinDesign.findUnique
        .mockResolvedValueOnce(design({ shareToken: null }))
        .mockResolvedValueOnce(null);
      prisma.cabinDesign.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.share(userId, designId)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('toQuoteInput', () => {
    it('flattens stored selections back into option ids for the pricing engine', () => {
      expect(service.toQuoteInput(design() as any)).toMatchObject({
        widthMm: 1400,
        optionIds: ['o-wall', 'o-floor'],
      });
    });
  });

  describe('layout finishes (design control v1)', () => {
    const dto = {
      widthMm: 1400,
      depthMm: 1100,
      heightMm: 2300,
      doorPlacements,
      optionIds: ['o-wall', 'o-floor'],
    } as any;
    const layout = (over: Record<string, unknown> = {}) => ({
      handrail: { walls: ['BACK'], heightMm: 900 },
      mirror: null,
      featurePanel: null,
      skirtingMm: 100,
      ...over,
    });
    /** Wall-finish lookups (the ones filtered by group) answer from `walls`. */
    const catalog = (walls: string[]) =>
      prisma.cabinOption.findMany.mockImplementation(async ({ where }: any) =>
        where.group
          ? where.id.in.filter((id: string) => walls.includes(id)).map((id: string) => ({ id }))
          : [
              { id: 'o-wall', groupId: 'g-wall' },
              { id: 'o-floor', groupId: 'g-floor' },
            ],
      );
    const finishQueries = () => prisma.cabinOption.findMany.mock.calls.filter(([a]: any) => a.where.group);

    it('accepts per-wall, lower-band, door and skirting finishes that are active wall finishes, in one query', async () => {
      catalog(['fin-oak', 'fin-steel']);
      const full = layout({
        walls: { BACK: { optionId: 'fin-oak', split: { heightMm: 1000, lowerOptionId: 'fin-steel' }, glass: false } },
        doorFinishOptionId: 'fin-steel',
        skirtingOptionId: 'fin-steel',
        lighting: { temperature: 'COOL', brightness: 60, cove: false },
        cop: { buttons: 'SQUARE', display: 'LCD', braille: false },
      });
      await service.createDesign(userId, { ...dto, layout: full });
      expect(finishQueries()).toHaveLength(1);
      expect(finishQueries()[0][0].where).toEqual({
        id: { in: ['fin-oak', 'fin-steel'] },
        isActive: true,
        group: { renderSlot: 'WALL', isActive: true },
      });
      expect(prisma.cabinDesign.create.mock.calls[0][0].data.layout).toEqual(full);
    });

    it('400s a wall finish that is unknown, inactive or from another group, naming the field', async () => {
      catalog(['fin-oak']);
      await expect(
        service.createDesign(userId, { ...dto, layout: layout({ walls: { LEFT: { optionId: 'o-floor', glass: false } } }) }),
      ).rejects.toThrow(new BadRequestException('The left wall finish is not a wall finish in the catalog'));
      await expect(
        service.createDesign(userId, {
          ...dto,
          layout: layout({ walls: { RIGHT: { optionId: 'fin-oak', split: { heightMm: 900, lowerOptionId: 'gone' } } } }),
        }),
      ).rejects.toThrow(/right wall lower finish is not a wall finish/);
      await expect(
        service.createDesign(userId, { ...dto, layout: layout({ featurePanel: { wall: 'LEFT', offsetMm: 0, widthMm: 400, optionId: 'x', led: true } }) }),
      ).rejects.toThrow(/feature panel finish is not a wall finish/);
      expect(prisma.cabinDesign.create).not.toHaveBeenCalled();
    });

    it('checks the door and skirting finishes on an update, and skips the lookup when nothing is named', async () => {
      catalog(['fin-oak']);
      await expect(
        service.updateDesign(userId, designId, { layout: layout({ doorFinishOptionId: 'nope' }) } as any),
      ).rejects.toThrow(/door finish is not a wall finish/);
      await expect(
        service.updateDesign(userId, designId, { layout: layout({ skirtingOptionId: 'nope' }) } as any),
      ).rejects.toThrow(/skirting finish is not a wall finish/);
      expect(prisma.cabinDesign.update).not.toHaveBeenCalled();

      prisma.cabinOption.findMany.mockClear();
      await service.updateDesign(userId, designId, { layout: layout({ walls: { BACK: { optionId: null, glass: true } } }) } as any);
      await service.updateDesign(userId, designId, { layout: null } as any);
      await service.updateDesign(userId, designId, { name: 'x' } as any);
      expect(finishQueries()).toHaveLength(0);
    });
  });
});
