import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Patch,
  Query,
  UseGuards,
  ParseUUIDPipe,
  GoneException,
} from '@nestjs/common';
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
import { RegisterTraderDto } from '../auth/dto/register-trader.dto';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
import { UpdateCabinManufacturerDto } from './dto/admin-cabin-manufacturer.dto';
import { CabinStandardCatalogService } from './cabin-standard-catalog.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { cabinRefundSplit } from '../orders/wallet-refund';
import { CabinCommerceService } from './cabin-commerce.service';
import { ResolveCabinDisputeDto } from './dto/cabin-commerce.dto';
import {
  CreateCabinOptionGroupDto,
  UpdateCabinOptionGroupDto,
  CreateCabinOptionDto,
  UpdateCabinOptionDto,
  CreateCabinModelDto,
  UpdateCabinModelDto,
  CreateModelFromSharedDto,
  AdminAssignCabinOrderDto,
  CancelCabinOrderDto,
} from './dto/cabin-standard-catalog.dto';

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
    private readonly manufacturersService: CabinManufacturersAdminService,
    private readonly standardCatalog: CabinStandardCatalogService,
    private readonly assignment: CabinAssignmentService,
    private readonly commerce: CabinCommerceService,
  ) {}

  // ── Standard catalog: option groups ──

  @Get('option-groups')
  @ApiOperation({ summary: 'List option groups with their options' })
  listOptionGroups() {
    return this.standardCatalog.listGroups();
  }

  @Post('option-groups')
  @ApiOperation({ summary: 'Create an option group (a new category of choice)' })
  createOptionGroup(@Body() dto: CreateCabinOptionGroupDto) {
    return this.standardCatalog.createGroup(dto);
  }

  @Patch('option-groups/:id')
  @ApiOperation({
    summary: 'Update an option group',
    description:
      'Changing pricingBasis is refused once manufacturers have priced the group — ' +
      'their rates are expressed in the current unit.',
  })
  updateOptionGroup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCabinOptionGroupDto,
  ) {
    return this.standardCatalog.updateGroup(id, dto);
  }

  @Delete('option-groups/:id')
  deleteOptionGroup(@Param('id', ParseUUIDPipe) id: string) {
    return this.standardCatalog.deleteGroup(id);
  }

  // ── Standard catalog: options ──

  @Post('options')
  @ApiOperation({ summary: 'Add a standard option to a group' })
  createOption(@Body() dto: CreateCabinOptionDto) {
    return this.standardCatalog.createOption(dto);
  }

  @Patch('options/:id')
  updateOption(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCabinOptionDto) {
    return this.standardCatalog.updateOption(id, dto);
  }

  @Delete('options/:id')
  @ApiOperation({
    summary: 'Delete a standard option',
    description: 'Refused while any model or saved design still uses it — deactivate instead.',
  })
  deleteOption(@Param('id', ParseUUIDPipe) id: string) {
    return this.standardCatalog.deleteOption(id);
  }

  // ── Standard catalog: models ──

  @Get('models')
  listModels() {
    return this.standardCatalog.listModels();
  }

  @Post('models')
  @ApiOperation({ summary: 'Create a standard cabin model (a preset customers start from)' })
  createModel(@Body() dto: CreateCabinModelDto) {
    return this.standardCatalog.createModel(dto);
  }

  @Post('models/from-shared/:token')
  @ApiOperation({
    summary: 'Create a reference design from a shared studio design link',
    description: 'Copies the cabin (type, size, doors, load, finishes) — never who designed it.',
  })
  createModelFromShared(@Param('token') token: string, @Body() dto: CreateModelFromSharedDto) {
    return this.standardCatalog.createModelFromShared(token, dto);
  }

  @Patch('models/:id')
  updateModel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCabinModelDto) {
    return this.standardCatalog.updateModel(id, dto);
  }

  @Delete('models/:id')
  deleteModel(@Param('id', ParseUUIDPipe) id: string) {
    return this.standardCatalog.deleteModel(id);
  }

  // ── Assignment oversight ──

  @Post('orders/:id/assign')
  @ApiOperation({
    summary: 'Manually assign an escalated cabin order',
    description:
      'Rescue path when every chain member refused. quotedCost is what the manufacturer ' +
      'will be paid; the margin is the order total minus it, and may be negative.',
  })
  assignOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminAssignCabinOrderDto,
  ) {
    return this.assignment.adminAssign(id, dto.manufacturerId, dto.quotedCost);
  }

  @Post('orders/:id/cancel')
  @ApiOperation({
    summary: 'Cancel a cabin order, before or after a factory has taken it',
    description:
      'Before a factory accepts, the deposit is always refundable and outcome may be ' +
      'omitted. Once a factory has taken the job, outcome is required: REFUND the ' +
      'customer, or FORFEIT the deposit to the factory when the customer is at fault. ' +
      'The transfer itself is then recorded via refund-deposit / forfeit-deposit.',
  })
  async cancelOrder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelCabinOrderDto,
  ) {
    // adminCancel gives an unconfirmed deposit's wallet part back inside the
    // cancel transaction (orders/wallet-refund.ts).
    return this.assignment.adminCancel(id, dto.reason, dto.outcome);
  }

  // ── Cabin factories ──

  @Get('manufacturers')
  @ApiOperation({ summary: 'List cabin factories, including hidden and unverified ones' })
  listManufacturers(@Query('search') search?: string) {
    return this.manufacturersService.list(search);
  }

  @Get('manufacturers/:id')
  @ApiOperation({ summary: 'Get one cabin factory with catalog, pricing and recent orders' })
  getManufacturer(@Param('id', ParseUUIDPipe) id: string) {
    return this.manufacturersService.getOne(id);
  }

  @Post('manufacturers')
  @ApiOperation({ summary: 'Create a cabin factory account' })
  createManufacturer(@Body() dto: RegisterTraderDto) {
    return this.manufacturersService.create(dto);
  }

  @Patch('manufacturers/:id')
  @ApiOperation({ summary: 'Update a cabin factory profile or status' })
  updateManufacturer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCabinManufacturerDto,
  ) {
    return this.manufacturersService.update(id, dto);
  }

  @Delete('manufacturers/:id')
  @ApiOperation({ summary: 'Delete a cabin factory that has no orders or designs' })
  deleteManufacturer(@Param('id', ParseUUIDPipe) id: string) {
    return this.manufacturersService.remove(id);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List all cabin orders' })
  listOrders(
    @Query('manufacturerId') manufacturerId?: string,
    @Query('status') status?: OrderStatus,
    @Query('attention') attention?: string,
  ) {
    const queue = attention === 'DISPUTED' || attention === 'ESCALATED' ? attention : undefined;
    return this.ordersService.listAllOrders({ manufacturerId, status, attention: queue });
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

  // Owner decision (2026-12-01): every cabin order pays its deposit, there is
  // no waiver. The endpoint answers 410 so an old admin build can't waive;
  // WAIVED stays readable on historical orders.
  @Patch('orders/:id/waive-deposit')
  @ApiOperation({ summary: 'Retired: cabin deposits cannot be waived (410)' })
  waiveDeposit() {
    throw new GoneException({
      code: 'CABIN_DEPOSIT_WAIVER_DISABLED',
      message: 'لا يمكن إعفاء طلب الكابينة من العربون؛ كل الطلبات تدفع عربونًا.',
    });
  }

  @Patch('orders/:id/settle-deposit')
  @ApiOperation({
    summary: 'Settle deposit to manufacturer after delivery (deposit − dues)',
    description:
      'Admin only. DELIVERED is set by the factory itself, so confirm with the customer ' +
      'that the cabin arrived as ordered before settling — there is no automatic ' +
      'customer-dispute hold on cabin orders.',
  })
  settleDeposit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositTransferDto,
  ) {
    return this.escrowService.settleDeposit(id, user.id, dto.reference, dto.notes);
  }

  @Patch('orders/:id/refund-deposit')
  @ApiOperation({ summary: 'Refund deposit to customer (any cancellation whose outcome is REFUND)' })
  async refundDeposit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositTransferDto,
  ) {
    // The wallet part goes back to the wallet inside the refund transaction;
    // the reference covers only the bank-transfer part.
    const order = await this.escrowService.refundDeposit(id, user.id, dto.reference);
    // Catch-up for deposits refunded before the in-transaction credit (no-op otherwise).
    const creditedNow = await this.commerce.refundWalletPart(id, user.id);
    // walletRefunded = the wallet part (back in the wallet); transferRefundDue =
    // what finance transfers by bank — ONLY this, never the whole deposit.
    return { ...(order as any), ...cabinRefundSplit(order as any, creditedNow) };
  }

  @Patch('orders/:id/forfeit-deposit')
  @ApiOperation({ summary: 'Forfeit deposit to manufacturer (admin cancelled with outcome FORFEIT)' })
  forfeitDeposit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositTransferDto,
  ) {
    return this.escrowService.forfeitDeposit(id, user.id, dto.reference);
  }

  // ── Customer-confirmed delivery, disputes, designs → orders ──

  @Get('orders/:id/delivery')
  @ApiOperation({ summary: 'Delivery confirmation / dispute state of a cabin order' })
  delivery(@Param('id', ParseUUIDPipe) id: string) {
    return this.commerce.deliveryState(id);
  }

  @Post('orders/:id/resolve-dispute')
  @ApiOperation({ summary: 'Close a cabin dispute: RELEASE the escrow to payables now, or KEEP it for a manual settle' })
  resolveDispute(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveCabinDisputeDto) {
    return this.commerce.resolveDispute(id, user.id, dto.action);
  }

  @Get('conversion')
  @ApiOperation({ summary: 'Designs → orders conversion (studio funnel)' })
  conversion(@Query('from') from?: string, @Query('to') to?: string) {
    return this.commerce.conversion({ from, to });
  }
}
