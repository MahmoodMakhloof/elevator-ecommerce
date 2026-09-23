import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { ProjectOrdersService } from './project-orders.service';
import { UpdateProjectOrderStatusDto } from './dto/update-project-order-status.dto';
import { ReportProjectOrderDeliveryFailureDto } from './dto/report-project-order-delivery-failure.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryNotesService } from '../delivery-notes/delivery-notes.service';

@ApiTags('Project Orders')
@Controller('trader/project-orders')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ProjectOrdersController {
  constructor(
    private readonly projectOrdersService: ProjectOrdersService,
    private readonly prisma: PrismaService,
    private readonly deliveryNotesService: DeliveryNotesService,
  ) {}

  @Get(':id')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Get project order details (trader only)' })
  @ApiResponse({ status: 200, description: 'Project order retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - Project order not assigned to you' })
  @ApiResponse({ status: 404, description: 'Project order not found' })
  async getProjectOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    return this.projectOrdersService.getProjectOrderDetails(id, trader.id);
  }

  @Patch(':id/status')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Update project order status (trader only)' })
  @ApiResponse({ status: 200, description: 'Project order status updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 403, description: 'Forbidden - Project order not assigned to you' })
  @ApiResponse({ status: 404, description: 'Project order not found' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectOrderStatusDto,
    @CurrentUser() user: any,
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    await this.projectOrdersService.updateStatus(
      id,
      dto.status,
      trader.id,
      dto.status === 'CANCELLED' ? dto.cancellationReason?.trim() || undefined : undefined,
    );
    return { message: 'Project order status updated successfully' };
  }

  @Post(':id/delivery-failure')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Report delivery failure for project order (trader only)' })
  @ApiResponse({ status: 200, description: 'Delivery failure reported successfully' })
  @ApiResponse({ status: 400, description: 'Invalid delivery failure report' })
  @ApiResponse({ status: 403, description: 'Forbidden - Project order not assigned to you' })
  @ApiResponse({ status: 404, description: 'Project order not found' })
  async reportDeliveryFailure(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportProjectOrderDeliveryFailureDto,
    @CurrentUser() user: any,
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    // Validate notes if reason is OTHER
    if (dto.reason === 'OTHER' && (!dto.notes || dto.notes.trim() === '')) {
      // Same shape as class-validator errors so clients render one format.
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: ['notes is required when reason is OTHER'],
      });
    }

    return this.projectOrdersService.reportDeliveryFailure(
      id,
      dto.reason,
      dto.notes,
      trader.id,
    );
  }

  @Get(':id/invoice-html')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Get project order invoice HTML for printing (trader only)' })
  @ApiResponse({ status: 200, description: 'Invoice HTML retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - Project order not assigned to you' })
  @ApiResponse({ status: 404, description: 'Project order not found' })
  async getInvoiceHTML(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    const html = await this.projectOrdersService.generateInvoiceHTML(id, trader.id);
    return { html };
  }

  @Get(':id/delivery-note-html')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Get project order delivery note HTML for printing (trader only)' })
  @ApiResponse({ status: 200, description: 'Delivery note HTML retrieved successfully' })
  @ApiResponse({ status: 400, description: 'Cannot generate delivery note for this status' })
  @ApiResponse({ status: 403, description: 'Forbidden - Project order not assigned to you' })
  @ApiResponse({ status: 404, description: 'Project order not found' })
  async getDeliveryNoteHTML(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    // Validate trader owns the project order before reading (or creating)
    // its delivery note — the note HTML contains the customer's PII.
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id },
    });

    if (!projectOrder) {
      throw new NotFoundException('Project order not found');
    }

    if (projectOrder.traderId !== trader.id) {
      throw new ForbiddenException('Project order not assigned to you');
    }

    // Try to get existing delivery note, or create one if it doesn't exist
    let deliveryNote;
    try {
      deliveryNote = await this.deliveryNotesService.getDeliveryNoteByProjectOrder(id);
    } catch (error) {
      // If delivery note doesn't exist, create it
      deliveryNote = await this.deliveryNotesService.createDeliveryNote({
        projectOrderId: id,
        traderId: trader.id,
      });
    }

    // TRADER-only route — always the internal copy naming the supplier.
    const html = await this.deliveryNotesService.generateDeliveryNoteHTML(deliveryNote.id, 'INTERNAL');
    return { html };
  }

  @Post(':id/delivery-note')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Create delivery note for project order (trader only)' })
  @ApiResponse({ status: 200, description: 'Delivery note created successfully' })
  @ApiResponse({ status: 400, description: 'Cannot create delivery note for this status' })
  @ApiResponse({ status: 403, description: 'Forbidden - Project order not assigned to you' })
  @ApiResponse({ status: 404, description: 'Project order not found' })
  async createDeliveryNote(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: any,
  ) {
    // Get trader ID from user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    // Validate trader owns the project order
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id },
    });

    if (!projectOrder || projectOrder.traderId !== trader.id) {
      throw new NotFoundException('Project order not found or access denied');
    }

    // Create delivery note (or return existing one)
    const deliveryNote = await this.deliveryNotesService.createDeliveryNote({
      projectOrderId: id,
      traderId: trader.id,
    });

    // Also generate and return HTML for immediate printing — TRADER-only
    // route, always the internal copy naming the supplier.
    const html = await this.deliveryNotesService.generateDeliveryNoteHTML(deliveryNote.id, 'INTERNAL');

    return {
      deliveryNote: this.deliveryNotesService.toTraderDeliveryNoteView(deliveryNote),
      html,
    };
  }
}
