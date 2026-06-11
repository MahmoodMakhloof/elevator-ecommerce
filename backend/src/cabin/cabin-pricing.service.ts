import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from '../commissions/commission.service';
import { CabinDesignInputDto } from './dto/cabin-design.dto';

export interface CabinQuoteResult {
  manufacturerId: string;
  manufacturerPrice: number; // what the manufacturer is owed (supplierPrice)
  platformMarkup: number; // platform commission/margin
  total: number; // what the client pays (sellingPrice)
  commissionRate: number; // percentage applied
  currency: string;
  breakdown: {
    base: number;
    wall: number;
    ceiling: number;
    floor: number;
    doors: number;
  };
  // Resolved selections — snapshotted onto the order so later catalog edits don't mutate it
  selections: {
    wall?: { id: string; name: string; nameAr?: string | null; price: number };
    ceiling?: { id: string; name: string; nameAr?: string | null; price: number };
    floor?: { id: string; name: string; nameAr?: string | null; price: number; isMarble: boolean };
    doorStyle?: { id: string; name: string; nameAr?: string | null; price: number };
  };
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doorCount: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class CabinPricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
  ) {}

  /**
   * Authoritative price for a design against a manufacturer's own catalog.
   * Single source of truth: used by the public quote endpoint AND on submit.
   * Never trust a client-supplied price.
   */
  async quote(manufacturerId: string, design: CabinDesignInputDto): Promise<CabinQuoteResult> {
    // 1. Manufacturer must exist, be active, and be a cabin manufacturer
    const manufacturer = await this.prisma.traderProfile.findUnique({
      where: { id: manufacturerId },
      select: { id: true, isCabinManufacturer: true, isActive: true },
    });
    if (!manufacturer || !manufacturer.isCabinManufacturer || !manufacturer.isActive) {
      throw new NotFoundException('Cabin manufacturer not found');
    }

    // 2. Pricing profile
    const pricing = await this.prisma.cabinPricingProfile.findUnique({
      where: { manufacturerId },
    });
    if (!pricing || !pricing.isActive) {
      throw new BadRequestException('This manufacturer has not configured cabin pricing yet');
    }

    // 3. Dimension bounds
    const { widthMm, depthMm, heightMm } = design;
    this.assertInRange('width', widthMm, pricing.minWidthMm, pricing.maxWidthMm);
    this.assertInRange('depth', depthMm, pricing.minDepthMm, pricing.maxDepthMm);
    this.assertInRange('height', heightMm, pricing.minHeightMm, pricing.maxHeightMm);

    // 4. Doors
    const doors = design.doorPlacements ?? [];
    if (doors.length < 1) {
      throw new BadRequestException('At least one door is required');
    }

    // 5. Resolve + validate selections (each must belong to this manufacturer and be active)
    const wall = design.wallMaterialId
      ? await this.requireMaterial(manufacturerId, design.wallMaterialId, 'WALL')
      : null;
    const ceiling = design.ceilingMaterialId
      ? await this.requireMaterial(manufacturerId, design.ceilingMaterialId, 'CEILING')
      : null;
    const floor = design.floorOptionId
      ? await this.requireFloor(manufacturerId, design.floorOptionId)
      : null;
    const doorStyle = design.doorStyleId
      ? await this.requireDoorStyle(manufacturerId, design.doorStyleId)
      : null;

    // 6. Geometry (metres)
    const W = widthMm / 1000;
    const D = depthMm / 1000;
    const H = heightMm / 1000;
    const volume = W * D * H;
    const floorArea = W * D;
    const wallArea = 2 * (W + D) * H;

    // 7. Line items
    const base = pricing.basePrice + pricing.pricePerCubicMeter * volume;
    const wallCost = wall ? wall.priceModifier + wall.pricePerSqM * wallArea : 0;
    const ceilingCost = ceiling ? ceiling.priceModifier + ceiling.pricePerSqM * floorArea : 0;
    const floorCost = floor ? floor.priceModifier + floor.pricePerSqM * floorArea : 0;
    const doorStyleCost = doorStyle ? doorStyle.priceModifier * doors.length : 0;
    const extraDoorCost = pricing.pricePerExtraDoor * Math.max(0, doors.length - 1);
    const doorsCost = doorStyleCost + extraDoorCost;

    const manufacturerPrice = round2(base + wallCost + ceilingCost + floorCost + doorsCost);

    // 8. Platform markup — tiered: cabins use cabin_commission_rate (uncapped %)
    // unless the manufacturer has a custom VIP rate.
    const commissionRate = await this.commissionService.calculateCommissionRateForType(manufacturerId, 'CABIN');
    const platformMarkup = round2(manufacturerPrice * (commissionRate / 100));
    const total = round2(manufacturerPrice + platformMarkup);

    return {
      manufacturerId,
      manufacturerPrice,
      platformMarkup,
      total,
      commissionRate,
      currency: pricing.currency,
      breakdown: {
        base: round2(base),
        wall: round2(wallCost),
        ceiling: round2(ceilingCost),
        floor: round2(floorCost),
        doors: round2(doorsCost),
      },
      selections: {
        wall: wall ? { id: wall.id, name: wall.name, nameAr: wall.nameAr, price: round2(wallCost) } : undefined,
        ceiling: ceiling ? { id: ceiling.id, name: ceiling.name, nameAr: ceiling.nameAr, price: round2(ceilingCost) } : undefined,
        floor: floor ? { id: floor.id, name: floor.name, nameAr: floor.nameAr, price: round2(floorCost), isMarble: floor.isMarble } : undefined,
        doorStyle: doorStyle ? { id: doorStyle.id, name: doorStyle.name, nameAr: doorStyle.nameAr, price: round2(doorsCost) } : undefined,
      },
      dimensions: { widthMm, depthMm, heightMm },
      doorCount: doors.length,
    };
  }

  private assertInRange(label: string, value: number, min: number, max: number) {
    if (value < min || value > max) {
      throw new BadRequestException(`${label} must be between ${min}mm and ${max}mm`);
    }
  }

  private async requireMaterial(manufacturerId: string, id: string, kind: 'WALL' | 'CEILING') {
    const m = await this.prisma.cabinMaterial.findFirst({
      where: { id, manufacturerId, kind, isActive: true },
    });
    if (!m) {
      throw new BadRequestException(`Invalid ${kind.toLowerCase()} material selection`);
    }
    return m;
  }

  private async requireFloor(manufacturerId: string, id: string) {
    const f = await this.prisma.cabinFloorOption.findFirst({
      where: { id, manufacturerId, isActive: true },
    });
    if (!f) {
      throw new BadRequestException('Invalid floor/marble selection');
    }
    return f;
  }

  private async requireDoorStyle(manufacturerId: string, id: string) {
    const d = await this.prisma.cabinDoorStyle.findFirst({
      where: { id, manufacturerId, isActive: true },
    });
    if (!d) {
      throw new BadRequestException('Invalid door style selection');
    }
    return d;
  }
}
