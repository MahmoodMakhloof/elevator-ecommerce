import { Controller, Get, Post, Body, Param, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ShippingCostService } from './shipping-cost.service';
import { CalculateShippingCostDto } from './dto/calculate-shipping-cost.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Public } from '../common/decorators/public.decorator';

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
  calculateSubOrder(
    @Param('id') id: string,
    @Query('sourceSectionId') sourceSectionId?: string,
    @Query('destinationSectionId') destinationSectionId?: string
  ) {
    return this.shippingCostService.calculateSubOrderShippingCost(
      id,
      sourceSectionId,
      destinationSectionId
    );
  }

  @Get('order/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Calculate total shipping cost for an order' })
  calculateOrder(@Param('id') id: string) {
    return this.shippingCostService.calculateOrderShippingCost(id);
  }
}
