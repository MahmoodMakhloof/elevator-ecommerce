import { Controller, Get, Post, Body, Param, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ShippingCostService } from './shipping-cost.service';
import { CalculateShippingCostDto } from './dto/calculate-shipping-cost.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('shipping')
@Controller('shipping')
export class ShippingCostController {
  constructor(private readonly shippingCostService: ShippingCostService) {}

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
