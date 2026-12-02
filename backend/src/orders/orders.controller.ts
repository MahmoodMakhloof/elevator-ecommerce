import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Query,
  UseGuards,
  ForbiddenException,
  BadRequestException,
  Headers,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { OrdersService } from "./orders.service";
import { CreateOrderDto, PayFromWalletDto } from "./dto/create-order.dto";
import { clientIdempotencyKey } from "./order-wallet";
import { UpdateOrderStatusDto } from "./dto/update-order-status.dto";
import { SettleOrderDepositDto } from "./dto/settle-order-deposit.dto";
import { SubmitPaymentReceiptDto } from "./dto/submit-payment-receipt.dto";
import { ManualAssignDto } from "./dto/manual-assign.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Public } from "../common/decorators/public.decorator";

@ApiTags("orders")
@Controller("orders")
// RolesGuard is a no-op on handlers without @Roles, so adding it here only
// enables the decorator where it is actually used (currently :id/status).
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // Stricter than the global limit: order creation is the fake-order attack
  // surface, so cap bursts per client (overrides the app-wide limit). Tunable
  // via env (ORDER_CREATE_RATE_LIMIT) so ops can adjust and tests can disable.
  @Throttle({
    default: {
      limit: Number(process.env.ORDER_CREATE_RATE_LIMIT) || 5,
      ttl: Number(process.env.ORDER_CREATE_RATE_TTL_MS) || 60000,
    },
  })
  @Post()
  // Fake-order protection: much tighter than the global limit — nobody
  // legitimately places more than a few orders per minute. Env-overridable
  // (tests raise it the same way they raise RATE_LIMIT_LIMIT).
  @Throttle({
    default: {
      limit: parseInt(process.env.ORDER_CREATE_RATE_LIMIT || "5", 10),
      ttl: parseInt(process.env.RATE_LIMIT_TTL_MS || "60000", 10),
    },
  })
  @ApiOperation({ summary: "Create a new order" })
  create(
    @CurrentUser() user: any,
    @Body() dto: CreateOrderDto,
    @Headers("idempotency-key") idempotencyKey?: string,
  ) {
    return this.ordersService.create(user.id, dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: "Get all orders (filtered by role)" })
  findAll(@CurrentUser() user: any) {
    return this.ordersService.findAll(user.id, user.role);
  }

  /** Admin: displayed (priced supplier) vs actual (assigned) margin per order. */
  @Get("admin/margin-report")
  @Roles("ADMIN", "FINANCE")
  @ApiOperation({ summary: "Displayed vs actual margin per order (admin)" })
  marginReport(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("take") take?: string,
    @Query("onlyChanged") onlyChanged?: string,
    @Query("onlyNegative") onlyNegative?: string,
  ) {
    return this.ordersService.marginReport({
      from,
      to,
      take: take ? parseInt(take, 10) || undefined : undefined,
      onlyChanged: onlyChanged === "true",
      onlyNegative: onlyNegative === "true",
    });
  }

  @Get("pending-deposit")
  @ApiOperation({ summary: "Orders held awaiting a large-order deposit (admin only)" })
  async findPendingDeposit(@CurrentUser() user: any) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can view pending-deposit orders");
    }
    return this.ordersService.findPendingDeposit();
  }

  @Patch(":id/deposit")
  @ApiOperation({
    summary: "Confirm, reject, or waive a held order payment (admin only)",
  })
  async settleDeposit(
    @Param("id") id: string,
    @Body() body: SettleOrderDepositDto,
    @CurrentUser() user: any
  ) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can settle order deposits");
    }
    // No default: a typo'd or malformed action must never silently confirm
    // and release an order's fulfillment. Only these three exact values act.
    if (
      body?.action !== "CONFIRM" &&
      body?.action !== "WAIVE" &&
      body?.action !== "REJECT"
    ) {
      throw new BadRequestException(
        'action must be exactly "CONFIRM", "WAIVE", or "REJECT"'
      );
    }
    return this.ordersService.settleDeposit(id, user.id, body.action, body?.reason);
  }

  @Post(":id/payment-receipt")
  @ApiOperation({ summary: "Attach proof of a bank transfer for an order" })
  submitPaymentReceipt(
    @Param("id") id: string,
    @Body() dto: SubmitPaymentReceiptDto,
    @CurrentUser() user: any
  ) {
    return this.ordersService.submitPaymentReceipt(
      user.id,
      id,
      dto.receiptUrl,
      dto.reference
    );
  }

  /** Pay (the rest of) a held order from the wallet balance (docs/STORE.md "Wallet"). */
  @Post(":id/pay-from-wallet")
  @ApiOperation({ summary: "Pay a held order (fully or partly) from the wallet" })
  payFromWallet(
    @Param("id") id: string,
    @Body() dto: PayFromWalletDto,
    @CurrentUser() user: any,
    @Headers("idempotency-key") idemHeader?: string,
  ) {
    const key = clientIdempotencyKey(dto?.idempotencyKey, idemHeader);
    if (key === null) {
      throw new BadRequestException({ statusCode: 400, code: "INVALID_IDEMPOTENCY_KEY", message: "Invalid idempotency key" });
    }
    return this.ordersService.payOrderFromWallet(user.id, id, dto?.amount, key);
  }

  @Get(":id/timeline")
  @ApiOperation({ summary: "Order history and journey map (admin only)" })
  getTimeline(@Param("id") id: string, @CurrentUser() user: any) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can view an order's history");
    }
    return this.ordersService.getOrderTimeline(id);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get order by ID" })
  findOne(@Param("id") id: string, @CurrentUser() user: any) {
    return this.ordersService.findOne(id, user.id, user.role);
  }

  // Admin-only: cancelling the parent order cancels EVERY supplier's sub-order
  // and releases their stock, and DELIVERED marks it paid and accrues
  // commission. Suppliers drive their own shipment through
  // PATCH /sub-orders/:id/status, which is scoped to their assignment.
  @Patch(":id/cancel")
  @Roles("CUSTOMER")
  @ApiOperation({
    summary:
      "Cancel your own order while it is still PENDING or CONFIRMED (customer)",
  })
  cancelOwnOrder(@Param("id") id: string, @CurrentUser() user: any) {
    return this.ordersService.cancelOwnOrder(id, user.id);
  }

  @Patch(":id/status")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Update order status (admin only)" })
  updateStatus(
    @Param("id") id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: any
  ) {
    // Suppliers and manufacturers move their own sub-orders; customers never
    // move status. Only an admin may drive the order-level status.
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can change the order status");
    }
    return this.ordersService.updateStatus(
      id,
      dto.status as any,
      user.id,
      user.role
    );
  }


  @Get(":id/assignments")
  @ApiOperation({ summary: "Get order assignments (admin only)" })
  async getOrderAssignments(@Param("id") id: string, @CurrentUser() user: any) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can view order assignments");
    }
    return this.ordersService.getOrderAssignments(id);
  }

  // @Roles, not just the inline check below: now that the body has a DTO, the
  // ValidationPipe would otherwise reject a non-admin's malformed body with a
  // 400 before the handler ever ran — answering "your body is wrong" to
  // someone who is not allowed to call this at all. Guards run before pipes.
  @Post(":id/assignments/manual")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Manually assign trader to order item (admin only)" })
  async manuallyAssignTrader(
    @Param("id") orderId: string,
    @Body() body: ManualAssignDto,
    @CurrentUser() user: any
  ) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can manually assign traders");
    }
    return this.ordersService.manuallyAssignTrader(
      orderId,
      body.itemId,
      body.traderId,
      user.id
    );
  }

  @Get("items/:itemId/available-traders")
  @ApiOperation({ summary: "Get available traders for an item (admin only)" })
  async getAvailableTraders(
    @Param("itemId") itemId: string,
    @Query("quantity") quantity?: string,
    @CurrentUser() user?: any
  ) {
    if (!user || user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can view available traders");
    }
    return this.ordersService.getAvailableTradersForItem(
      itemId,
      quantity ? parseInt(quantity, 10) : 1
    );
  }
}
