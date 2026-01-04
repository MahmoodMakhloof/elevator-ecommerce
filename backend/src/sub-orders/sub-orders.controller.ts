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
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { SubOrdersService } from "./sub-orders.service";
import { OrderDetailsService } from "./order-details.service";
import { AssignSubOrderDto } from "./dto/assign-suborder.dto";
import { RejectSubOrderDto } from "./dto/reject-suborder.dto";
import { UpdateSubOrderStatusDto } from "./dto/update-suborder-status.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { InvoiceService } from "../payments/invoice.service";
import { DeliveryNotesService } from "../delivery-notes/delivery-notes.service";

@ApiTags("SubOrders")
@Controller("sub-orders")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SubOrdersController {
  constructor(
    private readonly subOrdersService: SubOrdersService,
    private readonly prisma: PrismaService,
    private readonly invoiceService: InvoiceService,
    private readonly deliveryNotesService: DeliveryNotesService,
    private readonly orderDetailsService: OrderDetailsService
  ) {}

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

  @Get("trader")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get all SubOrders for current trader with optional status filter" })
  @ApiResponse({ status: 200, description: "SubOrders retrieved successfully" })
  async getTraderSubOrders(
    @CurrentUser() user: any,
    @Query("status") status?: string
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });
    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }
    return this.subOrdersService.getSubOrdersForTrader(trader.id, status as any);
  }

  @Get("order/:orderId")
  @Roles("ADMIN", "TRADER", "CUSTOMER")
  @ApiOperation({ summary: "Get all SubOrders for an order" })
  @ApiResponse({ status: 200, description: "SubOrders retrieved successfully" })
  async getSubOrdersByOrder(@Param("orderId", ParseUUIDPipe) orderId: string) {
    return this.subOrdersService.getSubOrdersByOrder(orderId);
  }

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
    await this.subOrdersService.assignSubOrderToTrader(id, dto.traderId, "manual", user.id);
    return { message: "SubOrder assigned successfully" };
  }

  @Post(":id/accept")
  @Roles("TRADER")
  @ApiOperation({ summary: "Accept a SubOrder (trader only)" })
  @ApiResponse({ status: 200, description: "SubOrder accepted successfully" })
  @ApiResponse({ status: 400, description: "Invalid acceptance request" })
  @ApiResponse({ status: 403, description: "Forbidden - SubOrder not assigned to you" })
  async acceptSubOrder(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    await this.subOrdersService.acceptSubOrder(id, trader.id);
    return { message: "SubOrder accepted successfully" };
  }

  @Post(":id/reject")
  @Roles("TRADER")
  @ApiOperation({ summary: "Reject a SubOrder (trader only)" })
  @ApiResponse({ status: 200, description: "SubOrder rejected successfully" })
  @ApiResponse({ status: 400, description: "Invalid rejection request" })
  @ApiResponse({ status: 403, description: "Forbidden - SubOrder not assigned to you" })
  async rejectSubOrder(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RejectSubOrderDto,
    @CurrentUser() user: any
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    await this.subOrdersService.rejectSubOrder(id, trader.id, dto.reason);
    return { message: "SubOrder rejected successfully" };
  }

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
      user.id
    );
    return { message: "SubOrder status updated successfully" };
  }

  @Get(":id/invoice")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Get invoice for SubOrder" })
  @ApiResponse({ status: 200, description: "Invoice retrieved successfully" })
  @ApiResponse({ status: 404, description: "Invoice not found" })
  async getSubOrderInvoice(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("type") type?: "client" | "supplier",
    @CurrentUser() user?: any
  ) {
    // Default to supplier for backward compatibility
    const invoiceType = type || "supplier";

    // Validate access based on user role
    if (user?.role === "CUSTOMER" || user?.role === "USER") {
      // Customers can only access client invoices
      if (invoiceType !== "client") {
        throw new ForbiddenException("Customers can only access client invoices");
      }
    }

    // Validate trader owns the SubOrder for trader role
    if (user?.role === "TRADER") {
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

    return this.invoiceService.getSubOrderInvoice(id, invoiceType);
  }

  @Post(":id/confirm-cash-payment")
  @Roles("TRADER")
  @ApiOperation({ summary: "Confirm cash payment for SubOrder (trader only)" })
  @ApiResponse({ status: 200, description: "Cash payment confirmed successfully" })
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

    return this.subOrdersService.confirmCashPaymentForSubOrder(id, trader.id, user.id);
  }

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

    return this.deliveryNotesService.getDeliveryNoteBySubOrder(id);
  }

  @Get(":id/delivery-note/html")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Get delivery note HTML for printing" })
  @ApiResponse({ status: 200, description: "Delivery note HTML retrieved successfully" })
  async getDeliveryNoteHTML(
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

    const deliveryNote = await this.deliveryNotesService.getDeliveryNoteBySubOrder(id);
    const html = await this.deliveryNotesService.generateDeliveryNoteHTML(deliveryNote.id);
    return { html };
  }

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

    return this.deliveryNotesService.createDeliveryNote(id, trader.id);
  }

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

    const html = await this.orderDetailsService.generateOrderDetailsHTML(id);
    return { html };
  }
}

