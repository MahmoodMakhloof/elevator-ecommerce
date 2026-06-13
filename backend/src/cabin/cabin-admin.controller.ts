import { Controller, Get, Body, Param, Patch, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OrderStatus, DepositStatus } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinOrdersService } from './cabin-orders.service';
import { DepositEscrowService } from './deposit-escrow.service';
import { RejectDepositReceiptDto, DepositTransferDto } from './dto/deposit.dto';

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
    private readonly escrowService: DepositEscrowService,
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

  // ── Deposit escrow ──

  @Get('deposits')
  @ApiOperation({ summary: 'List cabin orders by deposit status (escrow work queues)' })
  listDeposits(@Query('status') status?: DepositStatus) {
    return this.escrowService.listDeposits({ depositStatus: status });
  }

  @Patch('orders/:id/confirm-deposit')
  @ApiOperation({ summary: 'Verify deposit funds arrived in the platform account (admin)' })
  confirmDeposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrowService.confirmDeposit(id, user.id);
  }

  @Patch('orders/:id/reject-deposit-receipt')
  @ApiOperation({ summary: 'Reject a submitted deposit receipt (admin)' })
  rejectDepositReceipt(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDepositReceiptDto,
  ) {
    return this.escrowService.rejectReceipt(id, user.id, dto.reason);
  }

  @Patch('orders/:id/waive-deposit')
  @ApiOperation({ summary: 'Waive cabin order deposit (admin, exceptional)' })
  waiveDeposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.escrowService.waiveDeposit(id, user.id);
  }

  @Patch('orders/:id/settle-deposit')
  @ApiOperation({ summary: 'Settle deposit to manufacturer after delivery (deposit − dues)' })
  settleDeposit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositTransferDto,
  ) {
    return this.escrowService.settleDeposit(id, user.id, dto.reference, dto.notes);
  }

  @Patch('orders/:id/refund-deposit')
  @ApiOperation({ summary: 'Refund deposit to customer (cancelled before manufacturing)' })
  refundDeposit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositTransferDto,
  ) {
    return this.escrowService.refundDeposit(id, user.id, dto.reference);
  }

  @Patch('orders/:id/forfeit-deposit')
  @ApiOperation({ summary: 'Forfeit deposit to manufacturer (cancelled after manufacturing started)' })
  forfeitDeposit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositTransferDto,
  ) {
    return this.escrowService.forfeitDeposit(id, user.id, dto.reference);
  }
}
