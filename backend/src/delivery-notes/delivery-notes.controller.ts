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
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { DeliveryNotesService } from "./delivery-notes.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { DeliveryNoteStatus, DeliveryConfirmationType } from "@prisma/client";

@ApiTags("Delivery Notes")
@Controller("delivery-notes")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DeliveryNotesController {
  constructor(
    private readonly deliveryNotesService: DeliveryNotesService,
    private readonly prisma: PrismaService
  ) {}

  // ============================================
  // TRADER ENDPOINTS
  // ============================================

  @Post("sub-orders/:subOrderId/create")
  @Roles("TRADER")
  @ApiOperation({ summary: "Create delivery note for SubOrder (trader only)" })
  @ApiResponse({ status: 201, description: "Delivery note created successfully" })
  async createDeliveryNote(
    @Param("subOrderId", ParseUUIDPipe) subOrderId: string,
    @CurrentUser() user: any,
    @Body() body?: { notes?: string }
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    // Validate trader owns the SubOrder
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
    });

    if (!subOrder || subOrder.traderId !== trader.id) {
      throw new NotFoundException("SubOrder not found or access denied");
    }

    return this.deliveryNotesService.createDeliveryNote(
      { subOrderId, traderId: trader.id },
      body?.notes
    );
  }

  @Post(":id/confirm")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Confirm delivery (triggers commission accrual)" })
  @ApiResponse({ status: 200, description: "Delivery confirmed successfully" })
  async confirmDelivery(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body: { confirmationType?: DeliveryConfirmationType; notes?: string }
  ) {
    // Validate access
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const deliveryNote = await this.prisma.deliveryNote.findUnique({
        where: { id },
      });
      if (!deliveryNote || deliveryNote.deliveredBy !== trader.id) {
        throw new NotFoundException("Delivery note not found or access denied");
      }
    }

    const confirmationType =
      body.confirmationType || DeliveryConfirmationType.VENDOR_CLICK;

    return this.deliveryNotesService.confirmDelivery(
      id,
      confirmationType,
      user.id,
      body.notes
    );
  }

  @Post(":id/reject")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Reject delivery" })
  @ApiResponse({ status: 200, description: "Delivery rejected successfully" })
  async rejectDelivery(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body: { reason: string }
  ) {
    // Validate access
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const deliveryNote = await this.prisma.deliveryNote.findUnique({
        where: { id },
      });
      if (!deliveryNote || deliveryNote.deliveredBy !== trader.id) {
        throw new NotFoundException("Delivery note not found or access denied");
      }
    }

    return this.deliveryNotesService.rejectDelivery(
      id,
      body.reason,
      user.id
    );
  }

  @Get("sub-orders/:subOrderId")
  @Roles("TRADER", "ADMIN", "CUSTOMER")
  @ApiOperation({ summary: "Get delivery note for SubOrder" })
  @ApiResponse({ status: 200, description: "Delivery note retrieved successfully" })
  async getDeliveryNoteBySubOrder(
    @Param("subOrderId", ParseUUIDPipe) subOrderId: string,
    @CurrentUser() user: any
  ) {
    // Validate access
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const subOrder = await this.prisma.subOrder.findUnique({
        where: { id: subOrderId },
      });
      if (!subOrder || subOrder.traderId !== trader.id) {
        throw new NotFoundException("SubOrder not found or access denied");
      }
    }

    return this.deliveryNotesService.getDeliveryNoteBySubOrder(subOrderId);
  }

  @Get(":id")
  @Roles("TRADER", "ADMIN", "CUSTOMER")
  @ApiOperation({ summary: "Get delivery note by ID" })
  @ApiResponse({ status: 200, description: "Delivery note retrieved successfully" })
  async getDeliveryNote(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Traders may only read their own delivery notes — the payload carries
    // the customer's PII. 404 if the note is missing, 403 if it belongs to
    // another trader (same semantics as the project-orders delivery-note
    // read path). Admins are allowed by the route.
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const deliveryNote = await this.prisma.deliveryNote.findUnique({
        where: { id },
        select: { deliveredBy: true },
      });
      if (!deliveryNote) {
        throw new NotFoundException(`Delivery note ${id} not found`);
      }
      if (deliveryNote.deliveredBy !== trader.id) {
        throw new ForbiddenException("Delivery note does not belong to you");
      }
    }

    return this.deliveryNotesService.getDeliveryNote(id);
  }

  @Get(":id/html")
  @Roles("TRADER", "ADMIN", "CUSTOMER")
  @ApiOperation({ summary: "Get delivery note HTML for printing" })
  @ApiResponse({ status: 200, description: "Delivery note HTML retrieved successfully" })
  async getDeliveryNoteHTML(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Traders may only read their own delivery-note HTML — the rendered page
    // carries the customer's PII. 404 if the note is missing, 403 if it belongs
    // to another trader (same gate as GET /:id). Admins and customers are
    // allowed by the route.
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const deliveryNote = await this.prisma.deliveryNote.findUnique({
        where: { id },
        select: { deliveredBy: true },
      });
      if (!deliveryNote) {
        throw new NotFoundException(`Delivery note ${id} not found`);
      }
      if (deliveryNote.deliveredBy !== trader.id) {
        throw new ForbiddenException("Delivery note does not belong to you");
      }
    }

    const html = await this.deliveryNotesService.generateDeliveryNoteHTML(id);
    return { html };
  }

  // ============================================
  // CLIENT ENDPOINTS
  // ============================================

  @Post(":id/acknowledge")
  @Roles("CUSTOMER")
  @ApiOperation({ summary: "Client acknowledges receipt (optional)" })
  @ApiResponse({ status: 200, description: "Delivery acknowledged successfully" })
  async acknowledgeDelivery(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body?: { feedback?: string }
  ) {
    // Validate client owns the order
    const deliveryNote = await this.deliveryNotesService.getDeliveryNote(id);
    const order = await this.prisma.order.findUnique({
      where: { id: deliveryNote.orderId || "" },
    });

    if (!order || order.userId !== user.id) {
      throw new NotFoundException("Delivery note not found or access denied");
    }

    return this.deliveryNotesService.confirmDelivery(
      id,
      DeliveryConfirmationType.CLIENT_ACK,
      user.id,
      body?.feedback
    );
  }

  // ============================================
  // ADMIN ENDPOINTS
  // ============================================

  @Get()
  @Roles("ADMIN")
  @ApiOperation({ summary: "List all delivery notes (admin only)" })
  @ApiResponse({ status: 200, description: "Delivery notes retrieved successfully" })
  async listDeliveryNotes(
    @Query("status") status?: DeliveryNoteStatus,
    @Query("traderId") traderId?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ) {
    return this.deliveryNotesService.listDeliveryNotes({
      status,
      traderId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });
  }

  @Patch(":id/override")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Admin override delivery status" })
  @ApiResponse({ status: 200, description: "Delivery status overridden successfully" })
  async adminOverride(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body: {
      status: DeliveryNoteStatus;
      confirmationType?: DeliveryConfirmationType;
      reason: string;
    }
  ) {
    if (body.status === DeliveryNoteStatus.CONFIRMED) {
      return this.deliveryNotesService.confirmDelivery(
        id,
        body.confirmationType || DeliveryConfirmationType.ADMIN_OVERRIDE,
        user.id,
        `Admin override: ${body.reason}`
      );
    } else if (body.status === DeliveryNoteStatus.REJECTED) {
      return this.deliveryNotesService.rejectDelivery(id, body.reason, user.id);
    } else {
      throw new BadRequestException("Invalid status for override");
    }
  }

  @Post("auto-confirm")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Trigger auto-confirmation for pending deliveries" })
  @ApiResponse({ status: 200, description: "Auto-confirmation triggered" })
  async autoConfirm(
    @Body() body?: { timeoutHours?: number }
  ) {
    return this.deliveryNotesService.autoConfirmPendingDeliveries(
      body?.timeoutHours || 48
    );
  }

  @Get("traders/:traderId/summary")
  @Roles("ADMIN", "TRADER")
  @ApiOperation({ summary: "Get trader delivery summary" })
  @ApiResponse({ status: 200, description: "Summary retrieved successfully" })
  async getTraderSummary(
    @Param("traderId", ParseUUIDPipe) traderId: string,
    @CurrentUser() user: any,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string
  ) {
    // Validate trader access
    if (user.role === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
      });
      if (!trader || trader.id !== traderId) {
        throw new NotFoundException("Trader profile not found or access denied");
      }
    }

    return this.deliveryNotesService.getTraderSummary(
      traderId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );
  }
}
