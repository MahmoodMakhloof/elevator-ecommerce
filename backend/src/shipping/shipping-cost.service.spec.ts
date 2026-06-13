import { NotFoundException } from '@nestjs/common';
import { ShippingCostService } from './shipping-cost.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for ShippingCostService.calculateShippingCost — the cost math
 * exercised directly with explicit numbers, including the quantity handling.
 *
 * Background: the public HTTP routes silently drop `quantity` because
 * ShippingItemDto.quantity has no class-validator decorator and the global
 * whitelisting ValidationPipe strips it (documented as a BUG and skipped in
 * shipping-cost.e2e-spec.ts). The *service* multiplies volume and weight by
 * quantity correctly — these tests prove that by calling the service method
 * directly, bypassing the DTO. Defaults (settings query returns []): base 20,
 * perKm 0.5, perVolume 0.01, perWeight 5, maxCost 500.
 */
describe('ShippingCostService.calculateShippingCost', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let sections: { getDistance: jest.Mock };
  let service: ShippingCostService;

  const SRC = 'section-src';
  const DST = 'section-dst';

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'section', 'systemSetting']);
    // No overrides configured -> service uses its built-in defaults.
    prisma.systemSetting.findMany.mockResolvedValue([]);
    sections = { getDistance: jest.fn() };
    service = new ShippingCostService(prisma as any, sections as any);
  });

  // An item 100 x 50 x 20 cm, 10 kg.
  const dimensionedItem = {
    id: 'item-1',
    length: 100,
    width: 50,
    height: 20,
    weight: 10,
  };

  it('computes the exact documented cost for qty 2 over 100 km (quantity IS applied in the service)', async () => {
    prisma.item.findMany.mockResolvedValue([dimensionedItem]);
    sections.getDistance.mockResolvedValue(100);

    const res = await service.calculateShippingCost({
      items: [{ itemId: 'item-1', quantity: 2 }],
      sourceSectionId: SRC,
      destinationSectionId: DST,
    });

    // volume = 100*50*20 * 2 = 200,000 cm³ -> /1000 = 200 L * 0.01 = 2
    // weight = 10 * 2 * 5            = 100
    // distance = 100 * 0.5           = 50
    // base                            = 20
    // total = 172
    expect(res.cost).toBe(172);
    expect(res.breakdown).toEqual({
      baseCost: 20,
      distanceCost: 50,
      volumeCost: 2,
      weightCost: 100,
      distanceKm: 100,
      totalVolume: 200000,
      totalWeight: 20,
    });
  });

  it('scales volume and weight linearly with quantity', async () => {
    prisma.item.findMany.mockResolvedValue([dimensionedItem]);
    sections.getDistance.mockResolvedValue(100);

    const qty1 = await service.calculateShippingCost({
      items: [{ itemId: 'item-1', quantity: 1 }],
      sourceSectionId: SRC,
      destinationSectionId: DST,
    });

    // qty 1: volume 100,000 -> 100 L * 0.01 = 1; weight 10 * 5 = 50; +20 +50 = 121
    expect(qty1.cost).toBe(121);
    expect(qty1.breakdown.volumeCost).toBe(1);
    expect(qty1.breakdown.weightCost).toBe(50);
    expect(qty1.breakdown.totalWeight).toBe(10);
  });

  it('items without dimensions/weight cost only base + distance', async () => {
    prisma.item.findMany.mockResolvedValue([
      { id: 'bare', length: null, width: null, height: null, weight: null },
    ]);
    sections.getDistance.mockResolvedValue(100);

    const res = await service.calculateShippingCost({
      items: [{ itemId: 'bare', quantity: 3 }],
      sourceSectionId: SRC,
      destinationSectionId: DST,
    });

    expect(res.cost).toBe(70); // 20 base + 50 distance
    expect(res.breakdown.volumeCost).toBe(0);
    expect(res.breakdown.weightCost).toBe(0);
  });

  it('caps the total at shipping_max_cost (raw distance component preserved)', async () => {
    prisma.item.findMany.mockResolvedValue([
      { id: 'bare', length: null, width: null, height: null, weight: null },
    ]);
    sections.getDistance.mockResolvedValue(10000); // 10,000 km -> 5,000 distance cost

    const res = await service.calculateShippingCost({
      items: [{ itemId: 'bare', quantity: 1 }],
      sourceSectionId: SRC,
      destinationSectionId: DST,
    });

    expect(res.cost).toBe(500); // capped at default maxCost
    expect(res.breakdown.distanceCost).toBe(5000); // raw, uncapped component
  });

  it('honors configured settings overrides', async () => {
    prisma.systemSetting.findMany.mockResolvedValue([
      { key: 'shipping_base_cost', value: '50' },
      { key: 'shipping_per_km_rate', value: '1' },
      { key: 'shipping_max_cost', value: '1000' },
    ]);
    prisma.item.findMany.mockResolvedValue([
      { id: 'bare', length: null, width: null, height: null, weight: null },
    ]);
    sections.getDistance.mockResolvedValue(200);

    const res = await service.calculateShippingCost({
      items: [{ itemId: 'bare', quantity: 1 }],
      sourceSectionId: SRC,
      destinationSectionId: DST,
    });

    // base 50 + distance 200 * 1 = 250
    expect(res.cost).toBe(250);
    expect(res.breakdown.baseCost).toBe(50);
    expect(res.breakdown.distanceCost).toBe(200);
  });

  it('source === destination contributes zero distance (just base)', async () => {
    prisma.item.findMany.mockResolvedValue([
      { id: 'bare', length: null, width: null, height: null, weight: null },
    ]);

    const res = await service.calculateShippingCost({
      items: [{ itemId: 'bare', quantity: 1 }],
      sourceSectionId: SRC,
      destinationSectionId: SRC,
    });

    expect(sections.getDistance).not.toHaveBeenCalled();
    expect(res.breakdown.distanceKm).toBe(0);
    expect(res.cost).toBe(20); // base only
  });

  it('a failing distance lookup degrades to 0 distance, not an error', async () => {
    prisma.item.findMany.mockResolvedValue([
      { id: 'bare', length: null, width: null, height: null, weight: null },
    ]);
    sections.getDistance.mockRejectedValue(new Error('no route'));

    const res = await service.calculateShippingCost({
      items: [{ itemId: 'bare', quantity: 1 }],
      sourceSectionId: SRC,
      destinationSectionId: DST,
    });

    expect(res.breakdown.distanceKm).toBe(0);
    expect(res.cost).toBe(20); // base only
  });

  it('404 when an item id cannot be resolved', async () => {
    // Two ids requested, only one returned -> count mismatch.
    prisma.item.findMany.mockResolvedValue([dimensionedItem]);
    await expect(
      service.calculateShippingCost({
        items: [
          { itemId: 'item-1', quantity: 1 },
          { itemId: 'missing', quantity: 1 },
        ],
        sourceSectionId: SRC,
        destinationSectionId: DST,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

/**
 * calculateShippingCostRange — the checkout shows the customer a "from X to Y"
 * band because the real cost depends on which supplier (origin) is assigned.
 * The band spans the cost at the CLOSEST active section (min) and the FARTHEST
 * (max); the constant base/volume/weight terms shift both ends equally.
 */
describe('ShippingCostService.calculateShippingCostRange', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let sections: { getDistance: jest.Mock };
  let service: ShippingCostService;

  const DST = 'section-dst';
  // Cairo destination; near section ~0 km, far section ~hundreds of km.
  const destCoords = { latitude: 30.0444, longitude: 31.2357 };

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'section', 'systemSetting']);
    prisma.systemSetting.findMany.mockResolvedValue([]); // defaults
    sections = { getDistance: jest.fn() };
    service = new ShippingCostService(prisma as any, sections as any);
  });

  const bareItem = { id: 'bare', length: null, width: null, height: null, weight: null };

  it('spans min (closest) to max (farthest) active section', async () => {
    prisma.item.findMany.mockResolvedValue([bareItem]);
    prisma.section.findUnique.mockResolvedValue(destCoords);
    // One section basically on top of the destination (~0 km) and one ~570 km away (Aswan).
    prisma.section.findMany.mockResolvedValue([
      { latitude: 30.0444, longitude: 31.2357 }, // ~0 km -> distance cost ~0
      { latitude: 24.0889, longitude: 32.8998 }, // ~far -> distance cost > 0
    ]);

    const res = await service.calculateShippingCostRange({
      items: [{ itemId: 'bare', quantity: 1 }],
      destinationSectionId: DST,
    });

    expect(res.min).toBe(20); // base only at ~0 km
    expect(res.max).toBeGreaterThan(res.min);
    expect(res.average).toBeGreaterThanOrEqual(res.min);
    expect(res.average).toBeLessThanOrEqual(res.max);
  });

  it('collapses to a single value when no other active sections exist', async () => {
    prisma.item.findMany.mockResolvedValue([bareItem]);
    prisma.section.findUnique.mockResolvedValue(destCoords);
    prisma.section.findMany.mockResolvedValue([]); // only the destination is active

    const res = await service.calculateShippingCostRange({
      items: [{ itemId: 'bare', quantity: 1 }],
      destinationSectionId: DST,
    });

    expect(res.min).toBe(20);
    expect(res.max).toBe(20); // distance 0 -> base only, both ends equal
  });

  it('caps the max end at shipping_max_cost', async () => {
    prisma.item.findMany.mockResolvedValue([bareItem]);
    prisma.section.findUnique.mockResolvedValue(destCoords);
    prisma.section.findMany.mockResolvedValue([
      { latitude: 30.0444, longitude: 31.2357 }, // near
      { latitude: -33.8688, longitude: 151.2093 }, // Sydney: > 10,000 km -> distance cost huge
    ]);

    const res = await service.calculateShippingCostRange({
      items: [{ itemId: 'bare', quantity: 1 }],
      destinationSectionId: DST,
    });

    expect(res.max).toBe(500); // capped at default maxCost
  });
});
