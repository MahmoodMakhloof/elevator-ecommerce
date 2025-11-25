import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InternalService } from './internal.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('Internal APIs (Admin Only)')
@Controller('internal')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class InternalController {
  constructor(private readonly internalService: InternalService) {}

  @Get('supplier-selection/:itemId')
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Get best supplier selection for an item (internal)',
    description: 'Returns supplier selection logic and pricing details',
  })
  async getSupplierSelection(@Param('itemId') itemId: string) {
    return this.internalService.getSupplierSelection(itemId);
  }

  @Get('margins')
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Get margin analytics (internal)',
    description: 'Returns aggregated margin data across orders',
  })
  async getMargins() {
    return this.internalService.getMargins();
  }

  @Get('margins/order/:orderId')
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Get margin details for a specific order (internal)',
  })
  async getOrderMargins(@Param('orderId') orderId: string) {
    return this.internalService.getOrderMargins(orderId);
  }
}

