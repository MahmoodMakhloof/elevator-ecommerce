/**
 * Client-side mirror of the server cabin pricing formula. ADVISORY ONLY —
 * powers the live price while designing. The server recomputes authoritatively
 * on quote/submit (see backend CabinPricingService). Keep this in lockstep with it.
 */
import type { CabinCatalog, CabinDesignInput } from './types';

export interface ClientPrice {
  manufacturerPrice: number;
  platformMarkup: number;
  total: number;
  currency: string;
  breakdown: { base: number; wall: number; ceiling: number; floor: number; doors: number };
  complete: boolean; // all required selections present
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeClientPrice(
  catalog: CabinCatalog | null,
  design: CabinDesignInput,
  commissionRatePct = 0,
): ClientPrice {
  const currency = catalog?.pricing?.currency ?? 'EGP';
  const empty: ClientPrice = {
    manufacturerPrice: 0,
    platformMarkup: 0,
    total: 0,
    currency,
    breakdown: { base: 0, wall: 0, ceiling: 0, floor: 0, doors: 0 },
    complete: false,
  };
  if (!catalog?.pricing) return empty;

  const p = catalog.pricing;
  const wall = catalog.wallMaterials.find((m) => m.id === design.wallMaterialId);
  const ceiling = catalog.ceilingMaterials.find((m) => m.id === design.ceilingMaterialId);
  const floor = catalog.floorOptions.find((f) => f.id === design.floorOptionId);
  const door = catalog.doorStyles.find((s) => s.id === design.doorStyleId);
  const doorCount = design.doorPlacements?.length ?? 0;

  const W = design.widthMm / 1000;
  const D = design.depthMm / 1000;
  const H = design.heightMm / 1000;
  const volume = W * D * H;
  const floorArea = W * D;
  const wallArea = 2 * (W + D) * H;

  const base = p.basePrice + p.pricePerCubicMeter * volume;
  const wallCost = wall ? wall.priceModifier + wall.pricePerSqM * wallArea : 0;
  const ceilingCost = ceiling ? ceiling.priceModifier + ceiling.pricePerSqM * floorArea : 0;
  const floorCost = floor ? floor.priceModifier + floor.pricePerSqM * floorArea : 0;
  const doorStyleCost = door ? door.priceModifier * doorCount : 0;
  const extraDoorCost = p.pricePerExtraDoor * Math.max(0, doorCount - 1);
  const doorsCost = doorStyleCost + extraDoorCost;

  const manufacturerPrice = round2(base + wallCost + ceilingCost + floorCost + doorsCost);
  const platformMarkup = round2(manufacturerPrice * (commissionRatePct / 100));
  const total = round2(manufacturerPrice + platformMarkup);

  const complete = Boolean(wall && ceiling && floor && door && doorCount >= 1);

  return {
    manufacturerPrice,
    platformMarkup,
    total,
    currency,
    breakdown: {
      base: round2(base),
      wall: round2(wallCost),
      ceiling: round2(ceilingCost),
      floor: round2(floorCost),
      doors: round2(doorsCost),
    },
    complete,
  };
}
