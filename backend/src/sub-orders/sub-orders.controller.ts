import { MemberAccess, actorIdOf } from '../business/member-access';
import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from "@nestjs/swagger";
import { SubOrdersService } from "./sub-orders.service";
import { OrderDetailsService } from "./order-details.service";
import { AssignSubOrderDto } from "./dto/assign-suborder.dto";
import {
  AdminSubOrderStatusDto,
  ReassignSubOrderDto,
  ReviewCustomerFaultDto,
  UnassignSubOrderDto,
} from "./dto/admin-sub-order.dto";
import { RepickDeliveryFeeDto, AdminDeliveryFeeDto } from "./dto/delivery-fee.dto";
import { UpdateSubOrderStatusDto } from "./dto/update-suborder-status.dto";
import { ReportDeliveryFailureDto } from "./dto/report-delivery-failure.dto";
import { RescheduleDeliveryDto } from "./dto/reschedule-delivery.dto";
import { CannotSourceDto } from "./dto/cannot-source.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { DeliveryNotesService } from "../delivery-notes/delivery-notes.service";
import { parsePageQuery, parseSearchWords, parseStatusList } from "../common/pagination.util";
import { SubOrderStatus } from "@prisma/client";

@ApiTags("SubOrders")
@Controller("sub-orders")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SubOrdersController {
  constructor(
    private readonly subOrdersService: SubOrdersService,
    private readonly prisma: PrismaService,
    private readonly deliveryNotesService: DeliveryNotesService,
    private readonly orderDetailsService: OrderDetailsService
  ) {}

  @MemberAccess('requests.respond')
  @Get("trader/accepted")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get accepted SubOrders for current trader" })
  @ApiResponse({ status: 200, description: "Accepted SubOrders retrieved successfully" })
  async getAcceptedSubOrders(@CurrentUser() user: any) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });
    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }
    return this.subOrdersService.getAcceptedSubOrdersForTrader(trader.id);
  }

  @MemberAccess('requests.respond')
  @Get("trader")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get all SubOrders for current trader with optional status filter" })
  @ApiResponse({ status: 200, description: "SubOrders retrieved successfully" })
  @ApiQuery({ name: "status", required: false, description: "One SubOrderStatus or a comma-separated list (ASSIGNED,ACCEPTED)" })
  @ApiQuery({ name: "search", required: false, description: "Every word (max 5, 100 chars) must match the order number, customer name/phone or an item name" })
  @ApiQuery({ name: "page", required: false, description: "1-based; when given the response is { items, total, page, limit, counts } (counts per status + all, ignoring the status filter)" })
  @ApiQuery({ name: "limit", required: false, description: "Page size (default 20, max 100); used with page" })
  async getTraderSubOrders(
    @CurrentUser() user: any,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ) {
    const paging = parsePageQuery(page, limit);
    const statuses = parseStatusList(status, Object.values(SubOrderStatus));
    const words = parseSearchWords(search);
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });
    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }
    // Without `page` the plain array is returned (the web trader portal reads it).
    return this.subOrdersService.getSubOrdersForTrader(trader.id, statuses, paging, { search: words });
  }

  @MemberAccess('requests.respond')
  @Get("order/:orderId")
  @Roles("ADMIN", "TRADER", "CUSTOMER")
  @ApiOperation({ summary: "Get all SubOrders for an order" })
  @ApiResponse({ status: 200, description: "SubOrders retrieved successfully" })
  async getSubOrdersByOrder(
    @Param("orderId", ParseUUIDPipe) orderId: string,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.getSubOrdersByOrder(orderId, user.id, user.role);
  }

  @MemberAccess('requests.respond')
  @Get(":id")
  @Roles("ADMIN", "TRADER", "CUSTOMER")
  @ApiOperation({ summary: "Get SubOrder by ID" })
  @ApiResponse({ status: 200, description: "SubOrder retrieved successfully" })
  @ApiResponse({ status: 404, description: "SubOrder not found" })
  async getSubOrderById(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.getSubOrderById(id, user.id, user.role);
  }

  @MemberAccess('requests.respond')
  @Get(":id/shipping-quotes")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Price each shipment size for this sub-order" })
  async getShippingQuotes(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    if (user.role === "ADMIN") return this.subOrdersService.getShippingQuotes(id, { isAdmin: true });
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId: user.id } });
    if (!trader) throw new NotFoundException("Trader profile not found");
    return this.subOrdersService.getShippingQuotes(id, { traderId: trader.id, isAdmin: false });
  }

  @MemberAccess('requests.respond')
  @Patch(":id/delivery-fee")
  @Roles("TRADER")
  @ApiOperation({ summary: "Correct the shipment size (and fee) before delivery" })
  async repickDeliveryFee(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RepickDeliveryFeeDto,
    @CurrentUser() user: any
  ) {
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId: user.id } });
    if (!trader) throw new NotFoundException("Trader profile not found");
    return this.subOrdersService.repickDeliveryFee(id, trader.id, dto.shippingClass, user.id);
  }

  @Post(":id/admin-delivery-fee")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Override a shipment's shipping fee (admin only)" })
  async overrideDeliveryFee(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdminDeliveryFeeDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.overrideDeliveryFee(id, user.id, dto.amount, dto.reason);
  }

  @Get(":id/available-traders")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Get available traders for a SubOrder (manual assignment)" })
  @ApiResponse({ status: 200, description: "Available traders retrieved successfully" })
  async getAvailableTraders(@Param("id", ParseUUIDPipe) id: string) {
    return this.subOrdersService.getAvailableTradersForSubOrder(id);
  }

  @Post(":id/assign")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Manually assign SubOrder to a trader (admin only)" })
  @ApiResponse({ status: 200, description: "SubOrder assigned successfully" })
  @ApiResponse({ status: 400, description: "Invalid assignment request" })
  @ApiResponse({ status: 404, description: "SubOrder or trader not found" })
  async assignSubOrder(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AssignSubOrderDto,
    @CurrentUser() user: any
  ) {
    // Explicit, audited override of the supplier selection (MANUAL + reason).
    await this.subOrdersService.assignSubOrderToTrader(id, dto.traderId, "manual", user.id, undefined, {
      note: dto.reason,
    });
    return { message: "SubOrder assigned successfully" };
  }

  @Post(":id/unassign")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Take a SubOrder back from its trader before it ships (admin only)" })
  async unassignSubOrder(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UnassignSubOrderDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.unassignSubOrder(id, user.id, dto.reason);
  }

  @Post(":id/reassign")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Move a SubOrder to another trader before it ships (admin only)" })
  async reassignSubOrder(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReassignSubOrderDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.reassignSubOrder(id, dto.traderId, user.id, dto.reason);
  }

  @Post(":id/admin-status")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Ship, deliver or cancel a SubOrder on the trader's behalf (admin only)" })
  async adminUpdateSubOrderStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdminSubOrderStatusDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.adminUpdateSubOrderStatus(id, user.id, dto);
  }

  // Accept/Reject endpoints removed - forced assignment automatically accepts when stock is available
  // Traders cannot manually accept or reject orders

  @MemberAccess('requests.respond')
  @Patch(":id/status")
  @Roles("TRADER")
  @ApiOperation({ summary: "Update SubOrder status (trader only)" })
  @ApiResponse({ status: 200, description: "SubOrder status updated successfully" })
  @ApiResponse({ status: 400, description: "Invalid status transition" })
  @ApiResponse({ status: 403, description: "Forbidden - SubOrder not assigned to you" })
  async updateSubOrderStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubOrderStatusDto,
    @CurrentUser() user: any
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    await this.subOrdersService.updateSubOrderStatus(
      id,
      trader.id,
      dto.status,
      // Status history records who really changed it (a team member or the owner).
      actorIdOf(user),
      { shippingClass: dto.shippingClass }
    );
    return { message: "SubOrder status updated successfully" };
  }

  @MemberAccess('requests.respond')
  @Post(":id/cannot-source")
  @Roles("TRADER")
  @ApiOperation({
    summary: "«تعذّر التوفير»: the assigned supplier cannot source this sub-order (ASSIGNED only); it is re-sourced to the next eligible supplier or joins the needs-sourcing queue",
  })
  @ApiResponse({ status: 200, description: "{ subOrderId, reassigned, needsSourcing }" })
  @ApiResponse({ status: 400, description: "Not ASSIGNED, or no reason" })
  @ApiResponse({ status: 403, description: "SubOrder not assigned to you" })
  async cannotSource(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CannotSourceDto,
    @CurrentUser() user: any
  ) {
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId: user.id } });
    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }
    return this.subOrdersService.cannotSource(id, trader.id, actorIdOf(user) ?? user.id, dto.reason);
  }

  // Money, not sales work: OWNER and ACCOUNTS (business-permissions.ts).
  @MemberAccess('money.confirm')
  @Post(":id/confirm-cash-payment")
  @Roles("TRADER")
  @ApiOperation({ summary: "DEPRECATED: Confirm cash payment for SubOrder (payment now auto-logged on DELIVERED)" })
  @ApiResponse({ status: 200, description: "Payment logged (deprecated method)" })
  @ApiResponse({ status: 400, description: "Invalid payment confirmation" })
  @ApiResponse({ status: 403, description: "Forbidden - SubOrder not assigned to you" })
  async confirmCashPayment(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    // DEPRECATED: Payment is now automatically logged when status becomes DELIVERED
    return this.subOrdersService.confirmCashPaymentForSubOrder(id, trader.id, actorIdOf(user) ?? user.id);
  }

  @MemberAccess('requests.respond')
  @Post(":id/delivery-failed")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Report delivery failure for SubOrder (trader only)" })
  @ApiResponse({ status: 200, description: "Delivery failure reported successfully" })
  @ApiResponse({ status: 400, description: "Invalid delivery failure report" })
  @ApiResponse({ status: 403, description: "Forbidden - SubOrder not assigned to you" })
  async reportDeliveryFailure(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReportDeliveryFailureDto,
    @CurrentUser() user: any
  ) {
    // An admin records the failure on behalf of the trader holding the order.
    let traderId: string;
    if (user.role === "ADMIN") {
      const subOrder = await this.prisma.subOrder.findUnique({
        where: { id },
        select: { traderId: true },
      });
      if (!subOrder) {
        throw new NotFoundException("SubOrder not found");
      }
      if (!subOrder.traderId) {
        throw new BadRequestException("الطلب مش متسند لتاجر.");
      }
      traderId = subOrder.traderId;
    } else {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      traderId = trader.id;
    }

    // Validate notes if reason is OTHER
    if (dto.reason === "OTHER" && (!dto.notes || dto.notes.trim() === "")) {
      throw new BadRequestException("Notes are required when reason is OTHER");
    }

    return this.subOrdersService.reportDeliveryFailure(
      id,
      traderId,
      dto.reason,
      dto.notes,
      { reportedByAdmin: user.role === "ADMIN" }
    );
  }

  @Post(":id/delivery-failure/review")
  @Roles("ADMIN")
  @ApiOperation({
    summary:
      "Confirm or dismiss a supplier-reported customer-fault delivery failure (admin only)",
  })
  async reviewCustomerFaultPenalty(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReviewCustomerFaultDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.reviewCustomerFaultPenalty(id, user.id, dto.action, dto.note);
  }

  @Post(":id/reschedule")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Reschedule failed delivery (admin only)" })
  @ApiResponse({ status: 200, description: "Delivery rescheduled successfully" })
  @ApiResponse({ status: 400, description: "Invalid reschedule request" })
  async rescheduleFailedDelivery(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RescheduleDeliveryDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.rescheduleFailedDelivery(
      id,
      user.id,
      dto.newDeliveryDate ? new Date(dto.newDeliveryDate) : undefined,
      dto.notes
    );
  }

  @MemberAccess('requests.respond')
  @Get(":id/delivery-note")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Get delivery note for SubOrder" })
  @ApiResponse({ status: 200, description: "Delivery note retrieved successfully" })
  @ApiResponse({ status: 404, description: "Delivery note not found" })
  async getDeliveryNote(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Validate trader owns the SubOrder
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const subOrder = await this.prisma.subOrder.findUnique({
        where: { id },
      });
      if (!subOrder || subOrder.traderId !== trader.id) {
        throw new NotFoundException("SubOrder not found or access denied");
      }
    }

    const note = await this.deliveryNotesService.getDeliveryNoteBySubOrder(id);
    return user.role === "TRADER"
      ? this.deliveryNotesService.toTraderDeliveryNoteView(note)
      : note;
  }

  @MemberAccess('requests.respond')
  @Get(":id/delivery-note/html")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Get delivery note HTML for printing" })
  @ApiResponse({ status: 200, description: "Delivery note HTML retrieved successfully" })
  async getDeliveryNoteHTML(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Validate trader owns the SubOrder
    let trader;
    if (user.role === "TRADER") {
      trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const subOrder = await this.prisma.subOrder.findUnique({
        where: { id },
      });
      if (!subOrder || subOrder.traderId !== trader.id) {
        throw new NotFoundException("SubOrder not found or access denied");
      }
    }

    // Try to get existing delivery note, or create one if it doesn't exist
    let deliveryNote;
    try {
      deliveryNote = await this.deliveryNotesService.getDeliveryNoteBySubOrder(id);
    } catch (error) {
      // If delivery note doesn't exist, create it (for traders only)
      if (user.role === "TRADER" && trader) {
        deliveryNote = await this.deliveryNotesService.createDeliveryNote(
          { subOrderId: id, traderId: trader.id }
        );
      } else {
        throw error; // Re-throw if admin or if creation fails
      }
    }

    // TRADER/ADMIN only route — always the internal copy naming the supplier.
    const html = await this.deliveryNotesService.generateDeliveryNoteHTML(deliveryNote.id, "INTERNAL");
    return { html };
  }

  @MemberAccess('requests.respond')
  @Post(":id/delivery-note/generate")
  @Roles("TRADER")
  @ApiOperation({ summary: "Generate delivery note for SubOrder (trader only)" })
  @ApiResponse({ status: 200, description: "Delivery note generated successfully" })
  async generateDeliveryNote(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    // Validate trader owns the SubOrder
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id },
    });

    if (!subOrder || subOrder.traderId !== trader.id) {
      throw new NotFoundException("SubOrder not found or access denied");
    }

    // Create delivery note (or return existing one)
    const deliveryNote = await this.deliveryNotesService.createDeliveryNote(
      { subOrderId: id, traderId: trader.id }
    );
    
    // Also generate and return HTML for immediate printing — TRADER-only
    // route, always the internal copy naming the supplier.
    const html = await this.deliveryNotesService.generateDeliveryNoteHTML(deliveryNote.id, "INTERNAL");

    return {
      deliveryNote: this.deliveryNotesService.toTraderDeliveryNoteView(deliveryNote),
      html
    };
  }

  @MemberAccess('requests.respond')
  @Get(":id/order-details-html")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Get order details HTML for printing (simple, no pricing)" })
  @ApiResponse({ status: 200, description: "Order details HTML retrieved successfully" })
  async getOrderDetailsHTML(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Validate trader owns the SubOrder
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const subOrder = await this.prisma.subOrder.findUnique({
        where: { id },
      });
      if (!subOrder || subOrder.traderId !== trader.id) {
        throw new NotFoundException("SubOrder not found or access denied");
      }
    }

    const html = await this.orderDetailsService.generateOrderDetailsHTML(id, {
      forTrader: user.role === "TRADER",
    });
    return { html };
  }
}

