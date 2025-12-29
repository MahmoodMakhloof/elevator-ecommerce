import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { DeliveryNotesService } from "./delivery-notes.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("Delivery Notes")
@Controller("sub-orders")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DeliveryNotesController {
  constructor(
    private readonly deliveryNotesService: DeliveryNotesService,
    private readonly prisma: PrismaService
  ) {}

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
}

