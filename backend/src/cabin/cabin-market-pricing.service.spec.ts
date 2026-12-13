import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { PrismaService } from '../prisma/prisma.service';
import { CabinWall } from './dto/cabin-design.dto';

/**
 * Geometry used throughout, so the expected numbers below are checkable by hand:
 *   W = 1.4m  D = 1.1m  H = 2.3m
 *   volume      = 3.542 m³
 *   floorArea   = 1.54  m²   (= ceilingArea)
 *   wallArea    = 11.5  m²   (= 2·(W+D)·H)
 *   doorCount   = 1
 */
const WIDTH_MM = 1400;
const DEPTH_MM = 1100;
const HEIGHT_MM = 2300;
const WALL_AREA = 11.5;
const FLOOR_AREA = 1.54;
const VOLUME = 3.542;

describe('CabinMarketPricingService', () => {
  let service: CabinMarketPricingService;

  const groups = {
    wall: {
      id: 'g-wall',
      code: 'WALL_MATERIAL',
      name: 'Wall material',
      nameAr: 'خامة الحوائط',
      pricingBasis: 'PER_SQM_WALL',
      selectionMode: 'SINGLE',
      isRequired: true,
      isActive: true,
      sortOrder: 1,
    },
    ceiling: {
      id: 'g-ceiling',
      code: 'CEILING_DESIGN',
      name: 'Ceiling',
      nameAr: 'السقف',
      pricingBasis: 'PER_SQM_CEILING',
      selectionMode: 'SINGLE',
      isRequired: false,
      isActive: true,
      sortOrder: 2,
    },
    floor: {
      id: 'g-floor',
      code: 'FLOOR_MARBLE',
      name: 'Floor',
      nameAr: 'الأرضية',
      pricingBasis: 'PER_SQM_FLOOR',
      selectionMode: 'SINGLE',
      isRequired: true,
      isActive: true,
      sortOrder: 3,
    },
    door: {
      id: 'g-door',
      code: 'DOOR_STYLE',
      name: 'Door style',
      nameAr: 'شكل الباب',
      pricingBasis: 'PER_DOOR',
      selectionMode: 'SINGLE',
      isRequired: true,
      isActive: true,
      sortOrder: 4,
    },
    handrail: {
      id: 'g-handrail',
      code: 'HANDRAIL',
      name: 'Handrail',
      nameAr: 'الهاندريل',
      pricingBasis: 'FLAT',
      selectionMode: 'SINGLE',
      isRequired: false,
      isActive: true,
      sortOrder: 5,
    },
    insulation: {
      id: 'g-insulation',
      code: 'INSULATION',
      name: 'Insulation',
      nameAr: 'العزل',
      pricingBasis: 'PER_CBM',
      selectionMode: 'SINGLE',
      isRequired: false,
      isActive: true,
      sortOrder: 6,
    },
  };

  const options: Record<string, any> = {
    'o-wall': { id: 'o-wall', groupId: groups.wall.id, name: 'Brushed Stainless', nameAr: 'استانلس', image: null, isActive: true, group: groups.wall },
    'o-wall2': { id: 'o-wall2', groupId: groups.wall.id, name: 'Gold Mirror', nameAr: 'ذهبي', image: null, isActive: true, group: groups.wall },
    'o-floor': { id: 'o-floor', groupId: groups.floor.id, name: 'Grey Marble', nameAr: 'رخام', image: null, isActive: true, group: groups.floor },
    'o-door': { id: 'o-door', groupId: groups.door.id, name: 'Centre Opening', nameAr: 'وسط', image: null, isActive: true, group: groups.door },
    'o-ceiling': { id: 'o-ceiling', groupId: groups.ceiling.id, name: 'LED Panel', nameAr: 'لد', image: null, isActive: true, group: groups.ceiling },
    'o-rail': { id: 'o-rail', groupId: groups.handrail.id, name: 'Round Rail', nameAr: 'دائري', image: null, isActive: true, group: groups.handrail },
    'o-insul': { id: 'o-insul', groupId: groups.insulation.id, name: 'Acoustic', nameAr: 'صوتي', image: null, isActive: true, group: groups.insulation },
  };

  /** Required-group coverage: wall + floor + door. */
  const REQUIRED_SELECTION = ['o-wall', 'o-floor', 'o-door'];

  const profile = (over: Partial<any> = {}) => ({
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
    leadTimeDays: 14,
    maxOpenOrders: 10,
    isActive: true,
    ...over,
  });

  /**
   * Price book helper. `prices` maps optionId -> price (or a full row override).
   * Any option not listed is simply absent, which makes the manufacturer ineligible.
   */
  const manufacturer = (
    id: string,
    prices: Record<string, number | Partial<any>>,
    over: Partial<any> = {},
  ) => {
    // Pulled out of `over` so a partial profile override merges into the defaults
    // instead of replacing the whole profile.
    const { cabinPricingProfile, ...rest } = over;
    return {
      id,
      companyName: `Manufacturer ${id}`,
      rating: 4,
      reliabilityScore: 100,
      creditBlocked: false,
      isActive: true,
      isCabinManufacturer: true,
      cabinPricingProfile:
        cabinPricingProfile === null ? null : profile(cabinPricingProfile ?? {}),
      cabinOptionPrices: Object.entries(prices).map(([optionId, v]) =>
        typeof v === 'number'
          ? { optionId, price: v, isOffered: true, leadTimeDaysDelta: 0 }
          : { optionId, price: 0, isOffered: true, leadTimeDaysDelta: 0, ...v },
      ),
      ...rest,
    };
  };

  /**
   * Manufacturer A's cost for REQUIRED_SELECTION:
   *   base    = 8000 + 1500·3.542            = 13,313
   *   wall    =  500 · 11.5                  =  5,750
   *   floor   = 1000 ·  1.54                 =  1,540
   *   door    = 2000 ·  1                    =  2,000
   *                                            -------
   *                                            22,603
   */
  const A_PRICES = { 'o-wall': 500, 'o-floor': 1000, 'o-door': 2000 };
  const A_COST = 22603;

  const mockPrisma = {
    cabinOption: { findMany: jest.fn() },
    cabinOptionGroup: { findMany: jest.fn() },
    traderProfile: { findMany: jest.fn() },
    cabinOrder: { groupBy: jest.fn() },
    systemSetting: { findMany: jest.fn(), findUnique: jest.fn() },
  };

  const design = (over: Partial<any> = {}) => ({
    widthMm: WIDTH_MM,
    depthMm: DEPTH_MM,
    heightMm: HEIGHT_MM,
    doorPlacements: [{ wall: CabinWall.FRONT, offsetMm: 250, widthMm: 900 }],
    optionIds: [...REQUIRED_SELECTION],
    ...over,
  });

  /**
   * Point the option/group lookups at the fixture tables.
   *
   * The group lookup honours the same filters Prisma would apply — including
   * `options: { some: { isActive: true } }` — because the service relies on an
   * empty group being filtered out, and a mock that ignored `where` would let
   * that break silently.
   */
  const extraGroups: any[] = [];

  const wireCatalog = () => {
    mockPrisma.cabinOption.findMany.mockImplementation(({ where }: any) =>
      Promise.resolve(
        (where.id.in as string[]).map((id) => options[id]).filter((o) => o && o.isActive),
      ),
    );

    mockPrisma.cabinOptionGroup.findMany.mockImplementation(({ where }: any) => {
      const table = [
        ...Object.values(groups).map((g: any) => ({
          ...g,
          options: Object.values(options).filter((o: any) => o.groupId === g.id),
        })),
        ...extraGroups,
      ];
      return Promise.resolve(
        table.filter((g: any) => {
          if (where?.isActive !== undefined && g.isActive !== where.isActive) return false;
          if (where?.isRequired !== undefined && g.isRequired !== where.isRequired) return false;
          if (where?.options?.some?.isActive !== undefined) {
            const hasUsable = (g.options ?? []).some(
              (o: any) => o.isActive === where.options.some.isActive,
            );
            if (!hasUsable) return false;
          }
          return true;
        }),
      );
    });
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CabinMarketPricingService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(CabinMarketPricingService);
    jest.clearAllMocks();
    extraGroups.length = 0;

    wireCatalog();
    mockPrisma.cabinOrder.groupBy.mockResolvedValue([]);
    // No overrides stored → every setting falls back to its POLICY_DEFAULT.
    mockPrisma.systemSetting.findMany.mockResolvedValue([]);
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
    mockPrisma.traderProfile.findMany.mockResolvedValue([manufacturer('A', A_PRICES)]);
  });

  // ───────────────────────── cost per pricing basis ─────────────────────────

  describe('pricing basis multipliers', () => {
    it('multiplies a PER_SQM_WALL option by the wall area', async () => {
      const quote = await service.quote(design());
      expect(line(quote, 'o-wall')).toBeCloseTo(500 * WALL_AREA, 2);
    });

    it('multiplies a PER_SQM_FLOOR option by the floor area', async () => {
      const quote = await service.quote(design());
      expect(line(quote, 'o-floor')).toBeCloseTo(1000 * FLOOR_AREA, 2);
    });

    it('multiplies a PER_SQM_CEILING option by the ceiling area', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', { ...A_PRICES, 'o-ceiling': 800 }),
      ]);
      const quote = await service.quote(design({ optionIds: [...REQUIRED_SELECTION, 'o-ceiling'] }));
      expect(line(quote, 'o-ceiling')).toBeCloseTo(800 * FLOOR_AREA, 2);
    });

    it('multiplies a PER_DOOR option by the number of doors', async () => {
      const twoDoors = [
        { wall: CabinWall.FRONT, offsetMm: 250, widthMm: 900 },
        { wall: CabinWall.BACK, offsetMm: 250, widthMm: 900 },
      ];
      const quote = await service.quote(design({ doorPlacements: twoDoors }));
      expect(line(quote, 'o-door')).toBeCloseTo(2000 * 2, 2);
    });

    it('counts a FLAT option once regardless of geometry', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', { ...A_PRICES, 'o-rail': 300 }),
      ]);
      const quote = await service.quote(design({ optionIds: [...REQUIRED_SELECTION, 'o-rail'] }));
      expect(line(quote, 'o-rail')).toBeCloseTo(300, 2);
    });

    it('multiplies a PER_CBM option by the volume', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', { ...A_PRICES, 'o-insul': 400 }),
      ]);
      const quote = await service.quote(design({ optionIds: [...REQUIRED_SELECTION, 'o-insul'] }));
      expect(line(quote, 'o-insul')).toBeCloseTo(400 * VOLUME, 2);
    });

    it('charges pricePerExtraDoor for every door beyond the first', async () => {
      const threeDoors = [
        { wall: CabinWall.FRONT, offsetMm: 250, widthMm: 900 },
        { wall: CabinWall.BACK, offsetMm: 250, widthMm: 900 },
        { wall: CabinWall.LEFT, offsetMm: 250, widthMm: 900 },
      ];
      const one = await service.quote(design());
      const three = await service.quote(design({ doorPlacements: threeDoors }));
      // two extra doors at 1200 each, plus two extra door-style charges at 2000
      expect(three.total - one.total).toBeCloseTo((2 * 1200 + 2 * 2000) * 1.04, 2);
    });
  });

  // ───────────────────────── design validation ─────────────────────────

  describe('design validation', () => {
    it('rejects a design missing a required group', async () => {
      await expect(service.quote(design({ optionIds: ['o-wall', 'o-floor'] }))).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects two options from the same SINGLE group', async () => {
      await expect(
        service.quote(design({ optionIds: [...REQUIRED_SELECTION, 'o-wall2'] })),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an option id that does not exist or is inactive', async () => {
      await expect(
        service.quote(design({ optionIds: [...REQUIRED_SELECTION, 'o-ghost'] })),
      ).rejects.toThrow(BadRequestException);
    });

    it('ignores a required group that has no options to choose from', async () => {
      // An admin creating a group before adding its options is normal, and the
      // public catalog hides empty groups — so demanding a pick from one strands
      // the customer on an error they cannot possibly satisfy.
      extraGroups.push({
        id: 'g-empty',
        code: 'VENTILATION',
        name: 'Ventilation',
        nameAr: null,
        pricingBasis: 'FLAT',
        selectionMode: 'SINGLE',
        isRequired: true,
        isActive: true,
        sortOrder: 9,
        options: [],
      });

      await expect(service.quote(design())).resolves.toBeDefined();
    });

    it('still demands a pick from a required group that does have options', async () => {
      await expect(service.quote(design({ optionIds: ['o-wall', 'o-floor'] }))).rejects.toThrow(
        /Door style is required/,
      );
    });

    it('rejects a design with no doors', async () => {
      await expect(service.quote(design({ doorPlacements: [] }))).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ───────────────────────── eligibility ─────────────────────────

  describe('eligibility', () => {
    it('excludes a manufacturer who has not priced a selected option', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', { 'o-wall': 500, 'o-floor': 1000 }), // no door price
      ]);
      await expect(service.quote(design())).rejects.toThrow(UnprocessableEntityException);
    });

    it('excludes a manufacturer who marked a selected option as not offered', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', { ...A_PRICES, 'o-door': { price: 2000, isOffered: false } }),
      ]);
      await expect(service.quote(design())).rejects.toThrow(UnprocessableEntityException);
    });

    it('names the option that made every manufacturer ineligible', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', { 'o-wall': 500, 'o-floor': 1000 }),
      ]);
      await expect(service.quote(design())).rejects.toThrow(/Centre Opening/);
    });

    it('excludes a manufacturer whose bounds cannot fit the design', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', A_PRICES, { cabinPricingProfile: { maxWidthMm: 1200 } }),
      ]);
      await expect(service.quote(design())).rejects.toThrow(/width/i);
    });

    it('excludes a manufacturer already at their open-order capacity', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', A_PRICES, { cabinPricingProfile: { maxOpenOrders: 3 } }),
      ]);
      mockPrisma.cabinOrder.groupBy.mockResolvedValue([{ manufacturerId: 'A', _count: { _all: 3 } }]);
      await expect(service.quote(design())).rejects.toThrow(UnprocessableEntityException);
    });

    it('keeps a manufacturer who is below their open-order capacity', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', A_PRICES, { cabinPricingProfile: { maxOpenOrders: 3 } }),
      ]);
      mockPrisma.cabinOrder.groupBy.mockResolvedValue([{ manufacturerId: 'A', _count: { _all: 2 } }]);
      await expect(service.quote(design())).resolves.toBeDefined();
    });

    it('excludes a manufacturer with no active pricing profile', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', A_PRICES, { cabinPricingProfile: null }),
      ]);
      await expect(service.quote(design())).rejects.toThrow(UnprocessableEntityException);
    });
  });

  // ───────────────────────── customer price ─────────────────────────

  describe('customer price', () => {
    it('prices a single-candidate market at that candidate cost plus the standard rate', async () => {
      const quote = await service.quote(design());
      expect(quote.total).toBeCloseTo(A_COST * 1.04, 2);
      expect(quote.commissionRate).toBe(4);
    });

    it('is built from the WORST cost in the chain, not the winner cost', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', A_PRICES), //          cost 22,603 — winner
        manufacturer('B', { 'o-wall': 520, 'o-floor': 1000, 'o-door': 2000 }), // +230
      ]);
      const quote = await service.quote(design());
      expect(quote.total).toBeCloseTo((A_COST + 230) * 1.04, 2);
    });

    it('has a breakdown that sums with the markup to exactly the total', async () => {
      const quote = await service.quote(design());
      const sum = quote.baseAmount + quote.lines.reduce((t, l) => t + l.amount, 0);
      expect(sum + quote.platformMarkup).toBeCloseTo(quote.total, 2);
    });

    it('ignores a manufacturer VIP rate — the customer price must not depend on who wins', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', A_PRICES, { customCommissionRate: 25 }),
      ]);
      const quote = await service.quote(design());
      expect(quote.total).toBeCloseTo(A_COST * 1.04, 2);
    });
  });

  // ───────────────────────── scoring and chain ─────────────────────────

  describe('chain construction', () => {
    const cheap = (id: string, wallPrice: number, over: Partial<any> = {}) =>
      manufacturer(id, { ...A_PRICES, 'o-wall': wallPrice }, over);

    it('orders the chain best-score first', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        cheap('EXPENSIVE', 520),
        cheap('CHEAP', 500),
      ]);
      const quote = await service.quote(design());
      expect(quote.chain.map((c) => c.manufacturerId)).toEqual(['CHEAP', 'EXPENSIVE']);
    });

    it('caps the chain at cabin_chain_size members', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        cheap('A', 500),
        cheap('B', 501),
        cheap('C', 502),
        cheap('D', 503),
        cheap('E', 504),
      ]);
      const quote = await service.quote(design());
      expect(quote.chain).toHaveLength(4);
    });

    it('drops candidates beyond the spread cap so one outlier cannot inflate the price', async () => {
      // Winner wall 500 → cost 22,603. A wall price of 800 adds 300·11.5 = 3,450,
      // i.e. +15.3% — just past the 15% default cap.
      mockPrisma.traderProfile.findMany.mockResolvedValue([cheap('A', 500), cheap('OUTLIER', 800)]);
      const quote = await service.quote(design());
      expect(quote.chain.map((c) => c.manufacturerId)).toEqual(['A']);
      expect(quote.total).toBeCloseTo(A_COST * 1.04, 2);
    });

    it('prefers the more reliable manufacturer when costs are equal', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('SHAKY', A_PRICES, { reliabilityScore: 40 }),
        manufacturer('SOLID', A_PRICES, { reliabilityScore: 100 }),
      ]);
      const quote = await service.quote(design());
      expect(quote.chain[0].manufacturerId).toBe('SOLID');
    });

    it('prefers the cheaper manufacturer when reliability is equal', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([cheap('DEARER', 510), cheap('CHEAPER', 500)]);
      const quote = await service.quote(design());
      expect(quote.chain[0].manufacturerId).toBe('CHEAPER');
    });

    it('puts a founding factory first among equally priced factories without changing the price', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('alpha', A_PRICES, { reliabilityScore: 100 }),
        manufacturer('zeta', A_PRICES, { reliabilityScore: 90, isFoundingFactory: true }),
      ]);
      const quote = await service.quote(design());
      expect(quote.chain.map((c) => c.manufacturerId)).toEqual(['zeta', 'alpha']);
      expect(quote.total).toBeCloseTo(A_COST * 1.04, 2);
    });

    it('a founding factory does not jump a cheaper one', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([cheap('CHEAP', 500), cheap('FOUNDER', 510, { isFoundingFactory: true })]);
      const quote = await service.quote(design());
      expect(quote.chain.map((c) => c.manufacturerId)).toEqual(['CHEAP', 'FOUNDER']);
    });

    it('breaks a dead-even tie deterministically by cost then id', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('zeta', A_PRICES),
        manufacturer('alpha', A_PRICES),
      ]);
      const first = await service.quote(design());
      const second = await service.quote(design());
      expect(first.chain.map((c) => c.manufacturerId)).toEqual(['alpha', 'zeta']);
      expect(second.chain.map((c) => c.manufacturerId)).toEqual(['alpha', 'zeta']);
    });

    it('flags a one-member chain as having no fallback', async () => {
      const quote = await service.quote(design());
      expect(quote.hasFallback).toBe(false);
    });

    it('reports a fallback once a second member survives the spread cap', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([cheap('A', 500), cheap('B', 505)]);
      const quote = await service.quote(design());
      expect(quote.hasFallback).toBe(true);
    });

    it('quotes the lead time as the slowest member of the chain', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('FAST', A_PRICES, { cabinPricingProfile: { leadTimeDays: 10 } }),
        manufacturer('SLOW', A_PRICES, { cabinPricingProfile: { leadTimeDays: 21 } }),
      ]);
      const quote = await service.quote(design());
      expect(quote.estimatedLeadTimeDays).toBe(21);
    });

    it('adds an option lead-time delta to the manufacturer base lead time', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([
        manufacturer('A', {
          ...A_PRICES,
          'o-wall': { price: 500, leadTimeDaysDelta: 7 },
        }),
      ]);
      const quote = await service.quote(design());
      expect(quote.estimatedLeadTimeDays).toBe(21);
    });
  });

  // ───────────────────────── empty market ─────────────────────────

  describe('empty market', () => {
    it('refuses to quote when no manufacturer is eligible', async () => {
      mockPrisma.traderProfile.findMany.mockResolvedValue([]);
      await expect(service.quote(design())).rejects.toThrow(UnprocessableEntityException);
    });

    it('never leaks manufacturer identity in the customer-facing projection', async () => {
      const quote = await service.quote(design());
      const publicQuote = service.toPublicQuote(quote);
      expect(JSON.stringify(publicQuote)).not.toContain('Manufacturer A');
      expect(publicQuote).not.toHaveProperty('chain');
    });
  });
});

/** Amount charged for one selected option in the quote breakdown. */
function line(quote: { lines: { optionId: string; amount: number }[] }, optionId: string): number {
  const found = quote.lines.find((l) => l.optionId === optionId);
  if (!found) throw new Error(`no breakdown line for ${optionId}`);
  return found.amount;
}
