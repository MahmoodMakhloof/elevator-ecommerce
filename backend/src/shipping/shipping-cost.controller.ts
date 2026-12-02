import { Controller, Get, Post, Body, Param, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ShippingCostService } from './shipping-cost.service';
import { CalculateShippingCostDto } from './dto/calculate-shipping-cost.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ShippingEstimateService } from './shipping-estimate.service';
import { PrismaService } from '../prisma/prisma.service';
import { SHIPPING_ESTIMATE_WARN_DEFAULT, SHIPPING_ESTIMATE_WARN_KEY } from './shipping-estimate';

@ApiTags('shipping')
@Controller('shipping')
export class ShippingCostController {
  constructor(
    private readonly shippingCostService: ShippingCostService,
    private readonly estimates: ShippingEstimateService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Estimated delivery fee per expected shipment for a cart and governorate,
   * labelled «تقديري، يتأكد بعد الشحن» (docs/STORE.md). Guests too.
   */
  @Public()
  @Post('estimate')
  @ApiOperation({ summary: 'Estimate delivery fees for a cart (per supplier shipment, estimate only)' })
  async estimate(@Body() dto: CalculateShippingCostDto) {
    return (await this.estimates.estimateCart(dto.items, dto.destinationSectionId)).view;
  }

  /** Admin: shipments whose final delivery fee is set, with the checkout estimate next to it. */
  @Get('admin/estimate-vs-final')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'FINANCE')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: checkout shipping estimate vs final delivery fee' })
  async estimateVsFinal(@Query('onlyFlagged') onlyFlagged?: string, @Query('take') take?: string) {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: SHIPPING_ESTIMATE_WARN_KEY } });
    const parsed = row ? parseFloat(row.value) : NaN;
    const threshold = Number.isFinite(parsed) ? parsed : SHIPPING_ESTIMATE_WARN_DEFAULT;
    const rows = await this.prisma.subOrder.findMany({
      where: {
        deliveryFee: { not: null },
        deliveryFeeEstimate: { not: null },
        ...(onlyFlagged === 'true' && threshold > 0 ? { deliveryFeeVariancePct: { gt: threshold } } : {}),
      },
      select: {
        id: true,
        orderId: true,
        shippingClass: true,
        deliveryFee: true,
        deliveryFeeEstimate: true,
        deliveryFeeVariancePct: true,
        deliveryFeeSetAt: true,
        order: { select: { orderNumber: true } },
        trader: { select: { companyName: true } },
      },
      orderBy: { deliveryFeeSetAt: 'desc' },
      take: Math.min(Math.max(parseInt(take ?? '100', 10) || 100, 1), 500),
    });
    return {
      threshold,
      rows: rows.map((r) => ({
        subOrderId: r.id,
        orderId: r.orderId,
        orderNumber: r.order?.orderNumber ?? null,
        supplier: r.trader?.companyName ?? null,
        shippingClass: r.shippingClass,
        estimate: Number(r.deliveryFeeEstimate),
        final: Number(r.deliveryFee),
        variancePct: r.deliveryFeeVariancePct === null ? null : Number(r.deliveryFeeVariancePct),
        flagged: threshold > 0 && r.deliveryFeeVariancePct !== null && Number(r.deliveryFeeVariancePct) > threshold,
        setAt: r.deliveryFeeSetAt,
      })),
    };
  }

  @Public()
  @Post('calculate')
  @ApiOperation({ summary: 'Calculate shipping cost for items and destination section' })
  calculate(@Body() dto: CalculateShippingCostDto) {
    return this.shippingCostService.calculateShippingCost(dto);
  }

  @Get('suborder/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Calculate shipping cost for a suborder' })
  async calculateSubOrder(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Query('sourceSectionId') sourceSectionId?: string,
    @Query('destinationSectionId') destinationSectionId?: string
  ) {
    await this.shippingCostService.assertShippingAccess({ subOrderId: id }, user);
    // Section overrides are an admin what-if tool; everyone else gets the
    // sub-order's own route.
    const isAdmin = user?.role === 'ADMIN';
    return this.shippingCostService.calculateSubOrderShippingCost(
      id,
      isAdmin ? sourceSectionId : undefined,
      isAdmin ? destinationSectionId : undefined
    );
  }

  @Get('order/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Calculate total shipping cost for an order' })
  async calculateOrder(@Param('id') id: string, @CurrentUser() user: any) {
    await this.shippingCostService.assertShippingAccess({ orderId: id }, user);
    return this.shippingCostService.calculateOrderShippingCost(id);
  }
}
