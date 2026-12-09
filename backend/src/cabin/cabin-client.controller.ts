import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  ParseUUIDPipe,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { PilotGate } from '../ops/pilot.guard';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CabinDesignsService } from './cabin-designs.service';
import { CabinOrdersService, toCustomerCabinOrderView } from './cabin-orders.service';
import { DepositEscrowService } from './deposit-escrow.service';
import { CabinCommerceService } from './cabin-commerce.service';
import { clientIdempotencyKey } from '../orders/order-wallet';
import { CabinCustomerCancelDto, CabinDisputeDto, CabinFactoryOffersDto, CabinWalletPayDto } from './dto/cabin-commerce.dto';
import { CabinAssignmentService } from './cabin-assignment.service';
import { SubmitCabinOrderDto } from './dto/cabin-design.dto';
import { SubmitDepositReceiptDto } from './dto/deposit.dto';
import {
  CreateStandardCabinDesignDto,
  UpdateStandardCabinDesignDto,
} from './dto/cabin-standard-catalog.dto';

/** Customer-facing Design-Your-Cabin endpoints: draft designs + submitted orders. */
@ApiTags('Cabin (client)')
@ApiBearerAuth()
@Controller('cabin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class CabinClientController {
  constructor(
    private readonly designsService: CabinDesignsService,
    private readonly ordersService: CabinOrdersService,
    private readonly escrowService: DepositEscrowService,
    private readonly commerce: CabinCommerceService,
    private readonly assignment: CabinAssignmentService,
  ) {}

  // ── Designs (DRAFT) ──
  @Post('designs')
  @ApiOperation({ summary: 'Save a cabin design (draft)' })
  createDesign(@CurrentUser() user: any, @Body() dto: CreateStandardCabinDesignDto) {
    return this.designsService.createDesign(user.id, dto);
  }

  @Get('designs')
  @ApiOperation({ summary: 'List my cabin designs' })
  listDesigns(@CurrentUser() user: any) {
    return this.designsService.listMyDesigns(user.id);
  }

  @Get('designs/:id')
  @ApiOperation({ summary: 'Get one of my cabin designs' })
  getDesign(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.designsService.getMyDesign(user.id, id);
  }

  @Patch('designs/:id')
  @ApiOperation({ summary: 'Update a draft cabin design' })
  updateDesign(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStandardCabinDesignDto,
  ) {
    return this.designsService.updateDesign(user.id, id, dto);
  }

  @Delete('designs/:id')
  @ApiOperation({ summary: 'Delete a draft cabin design' })
  deleteDesign(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.designsService.deleteDesign(user.id, id);
  }

  @Post('designs/:id/share')
  @ApiOperation({ summary: 'Create (or fetch the existing) read-only share link for a design' })
  share(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.designsService.share(user.id, id);
  }

  @Delete('designs/:id/share')
  @ApiOperation({ summary: 'Revoke a design share link' })
  unshare(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.designsService.unshare(user.id, id);
  }

  @PilotGate('studio')
  @Post('designs/:id/submit')
  @ApiOperation({ summary: 'Submit a design — creates a custom cabin order' })
  submit(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitCabinOrderDto,
  ) {
    return this.ordersService.createFromDesign(user.id, id, dto).then(toCustomerCabinOrderView);
  }

  // ── Orders ──
  @Get('orders')
  @ApiOperation({ summary: 'List my cabin orders' })
  listOrders(@CurrentUser() user: any) {
    return this.ordersService.listMyOrders(user.id).then((orders) => orders.map(toCustomerCabinOrderView));
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Get one of my cabin orders' })
  getOrder(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.getMyOrder(user.id, id).then(toCustomerCabinOrderView);
  }

  // ── Deposit (paid to the platform account, held in escrow) ──

  @Get('payment-details')
  @ApiOperation({ summary: 'Platform bank/InstaPay details for paying a cabin deposit' })
  paymentDetails() {
    return this.escrowService.getPaymentDetails();
  }

  @Post('orders/:id/deposit-receipt')
  @ApiOperation({ summary: 'Submit proof of the deposit transfer (receipt URL + reference)' })
  submitDepositReceipt(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitDepositReceiptDto,
  ) {
    // The raw row carries the factory chain and internal costs — answer with the
    // same customer view GET orders/:id returns (the page swaps it in wholesale).
    return this.escrowService
      .submitReceipt(user.id, id, dto.receiptUrl, dto.reference)
      .then(() => this.ordersService.getMyOrder(user.id, id))
      .then(toCustomerCabinOrderView);
  }

  /** Pay (the rest of) the deposit from the wallet (docs/STORE.md "Wallet"). */
  @Post('orders/:id/pay-from-wallet')
  @ApiOperation({ summary: 'Pay the cabin deposit (fully or partly) from the wallet' })
  payFromWallet(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CabinWalletPayDto,
    @Headers('idempotency-key') idemHeader?: string,
  ) {
    const key = clientIdempotencyKey(dto?.idempotencyKey, idemHeader);
    if (key === null) {
      throw new BadRequestException({ statusCode: 400, code: 'INVALID_IDEMPOTENCY_KEY', message: 'Invalid idempotency key' });
    }
    return this.commerce.payDepositFromWallet(user.id, id, dto?.amount, key);
  }

  /** The customer cancels until a factory accepts the order (cabin-cancel-policy.ts). */
  @Post('orders/:id/cancel')
  @ApiOperation({
    summary: 'Cancel my cabin order before a factory accepts it',
    description:
      'Wallet part of the deposit returns to the wallet at once (exactly once); a confirmed bank-transfer deposit is ' +
      'flagged for finance (financeRefundDueAt) and refunded by bank. 409 CABIN_ALREADY_ACCEPTED after a factory accepted, ' +
      '409 CABIN_RECEIPT_UNDER_REVIEW while a receipt is being reviewed.',
  })
  async cancel(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CabinCustomerCancelDto) {
    await this.assignment.cancelBeforeAcceptance(id, { userId: user.id, by: 'CUSTOMER', reason: dto?.reason });
    return this.ordersService.getMyOrder(user.id, id).then(toCustomerCabinOrderView);
  }

  // ── Delivery confirmation («استلمت الكابينة») and disputes ──

  @Get('orders/:id/delivery')
  @ApiOperation({ summary: 'Delivery confirmation state, dispute window and release date' })
  delivery(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.getMyOrder(user.id, id).then(() => this.commerce.deliveryState(id));
  }

  @Post('orders/:id/confirm-received')
  @ApiOperation({ summary: 'Customer confirms the cabin arrived; escrow releases after the dispute window' })
  confirmReceived(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.commerce.confirmReceived(user.id, id);
  }

  @Post('orders/:id/dispute')
  @ApiOperation({ summary: 'Report a problem with a delivered cabin (stops the automatic release)' })
  dispute(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CabinDisputeDto) {
    return this.commerce.openDispute(user.id, id, dto.reason);
  }

  /** «اطلب عروض من مصانع»: tender draft (category cabin-manufacturing) from a design. */
  @Post('designs/:id/factory-offers')
  @ApiOperation({ summary: 'Create a tender draft asking factories to quote this design' })
  factoryOffers(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CabinFactoryOffersDto) {
    return this.commerce.requestFactoryOffers(user.id, id, dto ?? {});
  }
}
