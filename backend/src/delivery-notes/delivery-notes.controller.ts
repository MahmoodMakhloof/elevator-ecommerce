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
import {
  AcknowledgeDeliveryNoteDto,
  AdminConfirmSubOrderDeliveryDto,
  AdminOverrideDeliveryNoteDto,
  AutoConfirmDeliveryNotesDto,
  ConfirmDeliveryNoteDto,
  CreateDeliveryNoteDto,
  RejectDeliveryNoteDto,
} from "./dto/delivery-note.dto";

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

  @MemberAccess('requests.respond')
  @Post("sub-orders/:subOrderId/create")
  @Roles("TRADER")
  @ApiOperation({ summary: "Create delivery note for SubOrder (trader only)" })
  @ApiResponse({ status: 201, description: "Delivery note created successfully" })
  async createDeliveryNote(
    @Param("subOrderId", ParseUUIDPipe) subOrderId: string,
    @CurrentUser() user: any,
    @Body() body?: CreateDeliveryNoteDto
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

    const note = await this.deliveryNotesService.createDeliveryNote(
      { subOrderId, traderId: trader.id },
      body?.notes
    );
    return this.deliveryNotesService.toTraderDeliveryNoteView(note);
  }

  @MemberAccess('requests.respond')
  @Post(":id/confirm")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Confirm delivery (triggers commission accrual)" })
  @ApiResponse({ status: 200, description: "Delivery confirmed successfully" })
  async confirmDelivery(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body: ConfirmDeliveryNoteDto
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

    // A supplier's confirmation is always VENDOR_CLICK — the client-supplied
    // type is honoured for admins only, so a trader can never pass off their
    // own click as the customer's acknowledgement (CLIENT_ACK) or an admin
    // decision (ADMIN_OVERRIDE).
    const confirmationType =
      user.role === "ADMIN"
        ? body?.confirmationType || DeliveryConfirmationType.VENDOR_CLICK
        : DeliveryConfirmationType.VENDOR_CLICK;

    const result = await this.deliveryNotesService.confirmDelivery(
      id,
      confirmationType,
      // id/role decide access (the business); actorId is who really confirmed.
      { id: user.id, role: user.role, actorId: actorIdOf(user) },
      body?.notes
    );
    if (user.role === "TRADER") {
      // The supplier learns the note is confirmed, not the platform's margin.
      return {
        ...result,
        commissionRecord: result.commissionRecord
          ? { id: result.commissionRecord.id, status: result.commissionRecord.status }
          : null,
      };
    }
    return result;
  }

  // Admin-only: a supplier rejecting their own delivery note used to flip the
  // sub-order to REJECTED with no stock handling. Rejection now only marks the
  // note; the admin settles the sub-order via reschedule / cancel.
  @Post(":id/reject")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Reject delivery note (admin only; sub-order untouched)" })
  @ApiResponse({ status: 200, description: "Delivery rejected successfully" })
  async rejectDelivery(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body: RejectDeliveryNoteDto
  ) {
    return this.deliveryNotesService.rejectDelivery(
      id,
      body.reason,
      { id: user.id, role: user.role }
    );
  }

  @MemberAccess('requests.respond')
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
    } else if (user.role === "CUSTOMER") {
      const subOrder = await this.prisma.subOrder.findUnique({
        where: { id: subOrderId },
        include: { order: { select: { userId: true } } },
      });
      if (!subOrder || subOrder.order?.userId !== user.id) {
        throw new NotFoundException("SubOrder not found or access denied");
      }
    }

    return this.deliveryNotesService.getDeliveryNoteBySubOrder(subOrderId, user.role);
  }

  @MemberAccess('requests.respond')
  @Get(":id")
  @Roles("TRADER", "ADMIN", "CUSTOMER")
  @ApiOperation({ summary: "Get delivery note by ID" })
  @ApiResponse({ status: 200, description: "Delivery note retrieved successfully" })
  async getDeliveryNote(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Ownership is enforced in the service for every role (trader: own notes,
    // customer: own (sub)order/project order, admin: all). The payload carries
    // customer PII + commission margin, so unrelated principals get a 403.
    return this.deliveryNotesService.getDeliveryNoteForUser(
      id,
      user.id,
      user.role
    );
  }

  @MemberAccess('requests.respond')
  @Get(":id/html")
  @Roles("TRADER", "ADMIN", "CUSTOMER")
  @ApiOperation({ summary: "Get delivery note HTML for printing" })
  @ApiResponse({ status: 200, description: "Delivery note HTML retrieved successfully" })
  async getDeliveryNoteHTML(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any
  ) {
    // Ownership enforced in the service for every role (the rendered page
    // carries customer PII), so unrelated principals get a 403.
    const html = await this.deliveryNotesService.generateDeliveryNoteHTMLForUser(
      id,
      user.id,
      user.role
    );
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
    @Body() body?: AcknowledgeDeliveryNoteDto
  ) {
    // Validate client owns the order
    const deliveryNote = await this.deliveryNotesService.getDeliveryNote(id);
    const order = await this.prisma.order.findUnique({
      where: { id: deliveryNote.orderId || "" },
    });

    if (!order || order.userId !== user.id) {
      throw new NotFoundException("Delivery note not found or access denied");
    }

    await this.deliveryNotesService.confirmDelivery(
      id,
      DeliveryConfirmationType.CLIENT_ACK,
      { id: user.id, role: user.role },
      body?.feedback
    );
    // The customer gets their own delivery-note view back — never the raw
    // note or the commission record (the platform's margin on this delivery).
    return this.deliveryNotesService.toCustomerDeliveryNoteView(
      await this.deliveryNotesService.getDeliveryNote(id)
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

  /**
   * Admin confirms a delivered sub-order was really received (e.g. after
   * calling the customer). Creates the delivery note if the supplier never
   * issued one, and marks it ADMIN_OVERRIDE — which releases the supplier's
   * held money for payout without waiting out the hold window.
   */
  @Post("sub-orders/:subOrderId/admin-confirm")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Admin confirms a sub-order delivery (releases held money)" })
  async adminConfirmSubOrderDelivery(
    @Param("subOrderId", ParseUUIDPipe) subOrderId: string,
    @CurrentUser() user: any,
    @Body() body: AdminConfirmSubOrderDeliveryDto
  ) {
    return this.deliveryNotesService.adminConfirmSubOrderDelivery(
      subOrderId,
      { id: user.id, role: user.role },
      body.reason
    );
  }

  @Patch(":id/override")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Admin override delivery status" })
  @ApiResponse({ status: 200, description: "Delivery status overridden successfully" })
  async adminOverride(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
    @Body() body: AdminOverrideDeliveryNoteDto
  ) {
    if (body.status === DeliveryNoteStatus.CONFIRMED) {
      return this.deliveryNotesService.confirmDelivery(
        id,
        body.confirmationType || DeliveryConfirmationType.ADMIN_OVERRIDE,
        { id: user.id, role: user.role },
        `Admin override: ${body.reason}`
      );
    } else if (body.status === DeliveryNoteStatus.REJECTED) {
      return this.deliveryNotesService.rejectDelivery(id, body.reason, { id: user.id, role: user.role });
    } else {
      throw new BadRequestException("Invalid status for override");
    }
  }

  @Post("auto-confirm")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Trigger auto-confirmation for pending deliveries" })
  @ApiResponse({ status: 200, description: "Auto-confirmation triggered" })
  async autoConfirm(
    @Body() body?: AutoConfirmDeliveryNotesDto
  ) {
    return this.deliveryNotesService.autoConfirmPendingDeliveries(
      body?.timeoutHours || 48
    );
  }

  @MemberAccess('requests.respond')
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
