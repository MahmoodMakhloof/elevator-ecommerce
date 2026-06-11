import { Controller, Get, Param, Patch, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OrderStatus } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinOrdersService } from './cabin-orders.service';

/** Admin oversight of cabin manufacturers + all cabin orders. */
@ApiTags('Cabin (admin)')
@ApiBearerAuth()
@Controller('admin/cabin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class CabinAdminController {
  constructor(
    private readonly catalogService: CabinCatalogService,
    private readonly ordersService: CabinOrdersService,
  ) {}

  @Get('manufacturers')
  @ApiOperation({ summary: 'List cabin manufacturers' })
  listManufacturers() {
    return this.catalogService.listManufacturers();
  }

  @Get('orders')
  @ApiOperation({ summary: 'List all cabin orders' })
  listOrders(
    @Query('manufacturerId') manufacturerId?: string,
    @Query('status') status?: OrderStatus,
  ) {
    return this.ordersService.listAllOrders({ manufacturerId, status });
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Get a cabin order' })
  getOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.getAnyOrder(id);
  }

  @Patch('orders/:id/confirm-deposit')
  @ApiOperation({ summary: 'Confirm cabin order deposit received (admin)' })
  confirmDeposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.confirmDeposit(id, user.id);
  }

  @Patch('orders/:id/waive-deposit')
  @ApiOperation({ summary: 'Waive cabin order deposit (admin, exceptional)' })
  waiveDeposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.waiveDeposit(id, user.id);
  }
}
