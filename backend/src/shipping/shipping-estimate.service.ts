import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { ShippingCostService } from './shipping-cost.service';
import {
  EstimateDetailRow,
  EstimateLine,
  SHIPPING_ESTIMATE_LABEL_AR,
  SHIPPING_ESTIMATE_LABEL_EN,
  groupBySupplier,
} from './shipping-estimate';

export interface CartShippingEstimate {
  /** One per expected shipment; suppliers are never named to the customer. */
  shipments: Array<{ index: number; itemIds: string[]; shippingClass: string | null; estimate: number; minCost: number | null; maxCost: number | null }>;
  total: number;
  /** ISO 4217 of the destination's country (geo_countries.currency); EGP when it cannot be read. */
  currency: string;
  isEstimate: true;
  label: { ar: string; en: string };
}

/**
 * Estimated delivery fees for a cart, per expected supplier shipment
 * (docs/STORE.md "Shipping estimate"). The supplier per line is the one the
 * pricing engine priced it on — the one assignment now prefers
 * (orders/priced-supplier.ts) — so the estimate follows the real route.
 */
@Injectable()
export class ShippingEstimateService {
  private readonly logger = new Logger(ShippingEstimateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    private readonly shippingCost: ShippingCostService,
  ) {}

  async estimateCart(
    lines: EstimateLine[],
    destinationSectionId: string,
    supplierByItem?: Map<string, string | null | undefined>,
  ): Promise<{ view: CartShippingEstimate; detail: EstimateDetailRow[] }> {
    if (!destinationSectionId) throw new BadRequestException('Choose a governorate first');
    const clean = lines.filter((l) => l.itemId && l.quantity > 0);
    let suppliers = supplierByItem;
    if (!suppliers) {
      suppliers = new Map();
      for (const l of clean) {
        try {
          const p = await this.pricing.getItemPrice(l.itemId);
          suppliers.set(l.itemId, p.selectedSupplierId ?? null);
        } catch {
          suppliers.set(l.itemId, null); // unpriced line: estimated without a pickup point
        }
      }
    }
    const groups = groupBySupplier(clean, suppliers);
    const supplierIds = groups.map((g) => g.supplierId).filter(Boolean) as string[];
    const traders = supplierIds.length
      ? await this.prisma.traderProfile.findMany({
          where: { id: { in: supplierIds } },
          select: { id: true, pickupSectionId: true, sections: { select: { sectionId: true }, take: 1 } } as any,
        })
      : [];
    const pickup = new Map<string, string | undefined>(
      (traders as any[]).map((t) => [t.id, t.pickupSectionId || t.sections?.[0]?.sectionId || undefined]),
    );

    const detail: EstimateDetailRow[] = [];
    const shipments: CartShippingEstimate['shipments'] = [];
    let index = 0;
    for (const g of groups) {
      index++;
      try {
        const r = await this.shippingCost.calculateClassShippingCost({
          items: g.lines,
          destinationSectionId,
          sourceSectionId: g.supplierId ? pickup.get(g.supplierId) : undefined,
        });
        detail.push({ supplierId: g.supplierId, itemIds: g.lines.map((l) => l.itemId), shippingClass: r.shippingClass, estimate: r.cost });
        shipments.push({ index, itemIds: g.lines.map((l) => l.itemId), shippingClass: r.shippingClass, estimate: r.cost, minCost: r.minCost, maxCost: r.maxCost });
      } catch (err) {
        this.logger.warn(`Shipping estimate failed for a shipment: ${(err as Error).message}`);
      }
    }
    const total = shipments.reduce((a, s) => a + s.estimate, 0);
    return {
      view: {
        shipments,
        total,
        currency: await this.currencyOfSection(destinationSectionId),
        isEstimate: true,
        label: { ar: SHIPPING_ESTIMATE_LABEL_AR, en: SHIPPING_ESTIMATE_LABEL_EN },
      },
      detail,
    };
  }

  /** The delivery zone's country currency (never throws: an estimate is not worth failing over). */
  async currencyOfSection(sectionId: string): Promise<string> {
    try {
      const row: any = await this.prisma.section.findUnique({
        where: { id: sectionId },
        select: { region: { select: { country: { select: { currency: true } } } } } as any,
      });
      const code = String(row?.region?.country?.currency ?? '').trim().toUpperCase();
      return /^[A-Z]{3}$/.test(code) ? code : 'EGP';
    } catch {
      return 'EGP';
    }
  }
}
