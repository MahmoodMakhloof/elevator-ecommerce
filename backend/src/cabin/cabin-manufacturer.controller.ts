import { MemberAccess } from '../business/member-access';
import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
  GoneException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OrderStatus } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinOrdersService } from './cabin-orders.service';
import { CabinStandardCatalogService } from './cabin-standard-catalog.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { UpsertCabinPricingDto, UpdateCabinOrderStatusDto } from './dto/cabin-catalog.dto';
import { SaveOptionPricesDto, RejectCabinOrderDto } from './dto/cabin-standard-catalog.dto';

/** Cabin manufacturer dashboard endpoints — own catalog + incoming orders. */
@ApiTags('Cabin (manufacturer)')
@ApiBearerAuth()
@Controller('cabin/manufacturer')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CABIN_MANUFACTURER')
export class CabinManufacturerController {
  constructor(
    private readonly catalogService: CabinCatalogService,
    private readonly ordersService: CabinOrdersService,
    private readonly standardCatalog: CabinStandardCatalogService,
    private readonly assignment: CabinAssignmentService,
    private readonly prisma: PrismaService,
  ) {}

  /** Resolve the caller's TraderProfile id (their manufacturer id). */
  private async manufacturerId(user: any): Promise<string> {
    const profile = await this.prisma.traderProfile.findUnique({
      where: { userId: user.id },
      select: { id: true, isCabinManufacturer: true },
    });
    if (!profile || !profile.isCabinManufacturer) {
      throw new NotFoundException('Cabin manufacturer profile not found');
    }
    return profile.id;
  }

  // ── Price book: my prices against the admin standard catalog ──

  @MemberAccess('catalog.write')
  @Get('price-book')
  @ApiOperation({
    summary: 'My price for every standard option',
    description:
      'Options I have not priced come back as price: null, isOffered: false — those ' +
      'are the ones quietly costing me orders.',
  })
  async getPriceBook(@CurrentUser() user: any) {
    return this.standardCatalog.getPriceBook(await this.manufacturerId(user));
  }

  @MemberAccess('catalog.write')
  @Put('price-book')
  @ApiOperation({ summary: 'Save my prices for a batch of standard options' })
  async savePriceBook(@CurrentUser() user: any, @Body() dto: SaveOptionPricesDto) {
    return this.standardCatalog.savePrices(await this.manufacturerId(user), dto);
  }

  // ── Assignment offers ──

  @MemberAccess('requests.respond')
  @Get('orders/offered')
  @ApiOperation({
    summary: 'Cabin orders offered to me and awaiting my answer',
    description:
      'yourPrice is what I get paid, not what the customer pays. The customer name, ' +
      'phone and address are withheld until I accept.',
  })
  async listOfferedOrders(@CurrentUser() user: any) {
    return this.ordersService.listOfferedOrders(await this.manufacturerId(user));
  }

  @MemberAccess('requests.respond')
  @Patch('orders/:id/accept')
  @ApiOperation({
    summary: 'Take a cabin order I have been offered',
    description: 'Pays me the cost frozen when the order was placed, not a fresh quote.',
  })
  async acceptOrder(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    const manufacturerId = await this.manufacturerId(user);
    await this.assignment.accept(manufacturerId, id);
    return this.ordersService.getManufacturerOrder(manufacturerId, id);
  }

  @MemberAccess('requests.respond')
  @Patch('orders/:id/reject')
  @ApiOperation({
    summary: 'Decline a cabin order I have been offered',
    description: 'The order moves to the next manufacturer automatically. Costs reliability score.',
  })
  async rejectOrder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectCabinOrderDto,
  ) {
    await this.assignment.reject(await this.manufacturerId(user), id, dto.reason);
    return { ok: true };
  }

  // ── Legacy per-manufacturer catalog (materials / floors / door styles) ──
  //
  // Retired: the admin owns the standard catalog and factories only price it
  // (price-book). Nothing prices from these rows any more, so writes answer
  // 410 Gone instead of silently accepting edits that change nothing. Reads stay
  // for historical orders.

  private retired(): never {
    throw new GoneException(
      'The per-factory catalog is retired — the platform owns the cabin catalog; set your prices in the price book (PUT /cabin/manufacturer/price-book)',
    );
  }

  // ── Materials ──
  @MemberAccess('catalog.write')
  @Get('materials')
  @ApiOperation({ summary: 'List my wall/ceiling materials' })
  async listMaterials(@CurrentUser() user: any) {
    return this.catalogService.listMyMaterials(await this.manufacturerId(user));
  }

  @MemberAccess('catalog.write')
  @Post('materials')
  createMaterial(): never {
    return this.retired();
  }

  @MemberAccess('catalog.write')
  @Patch('materials/:id')
  updateMaterial(): never {
    return this.retired();
  }

  @MemberAccess('catalog.write')
  @Delete('materials/:id')
  deleteMaterial(): never {
    return this.retired();
  }

  // ── Floor / marble options ──
  @MemberAccess('catalog.write')
  @Get('floors')
  @ApiOperation({ summary: 'List my floor/marble options' })
  async listFloors(@CurrentUser() user: any) {
    return this.catalogService.listMyFloors(await this.manufacturerId(user));
  }

  @MemberAccess('catalog.write')
  @Post('floors')
  createFloor(): never {
    return this.retired();
  }

  @MemberAccess('catalog.write')
  @Patch('floors/:id')
  updateFloor(): never {
    return this.retired();
  }

  @MemberAccess('catalog.write')
  @Delete('floors/:id')
  deleteFloor(): never {
    return this.retired();
  }

  // ── Door styles ──
  @MemberAccess('catalog.write')
  @Get('door-styles')
  @ApiOperation({ summary: 'List my door styles' })
  async listDoorStyles(@CurrentUser() user: any) {
    return this.catalogService.listMyDoorStyles(await this.manufacturerId(user));
  }

  @MemberAccess('catalog.write')
  @Post('door-styles')
  createDoorStyle(): never {
    return this.retired();
  }

  @MemberAccess('catalog.write')
  @Patch('door-styles/:id')
  updateDoorStyle(): never {
    return this.retired();
  }

  @MemberAccess('catalog.write')
  @Delete('door-styles/:id')
  deleteDoorStyle(): never {
    return this.retired();
  }

  // ── Pricing profile ──
  @MemberAccess('catalog.write')
  @Get('pricing')
  @ApiOperation({ summary: 'Get my cabin pricing profile' })
  async getPricing(@CurrentUser() user: any) {
    return this.catalogService.getMyPricing(await this.manufacturerId(user));
  }

  @MemberAccess('catalog.write')
  @Put('pricing')
  @ApiOperation({ summary: 'Create/update my cabin pricing profile' })
  async upsertPricing(@CurrentUser() user: any, @Body() dto: UpsertCabinPricingDto) {
    return this.catalogService.upsertPricing(await this.manufacturerId(user), dto);
  }

  // ── Incoming cabin orders ──
  @MemberAccess('requests.respond')
  @Get('orders')
  @ApiOperation({ summary: 'List incoming cabin orders' })
  async listOrders(@CurrentUser() user: any, @Query('status') status?: OrderStatus) {
    return this.ordersService.listManufacturerOrders(await this.manufacturerId(user), status);
  }

  @MemberAccess('requests.respond')
  @Get('orders/:id')
  @ApiOperation({ summary: 'Get an incoming cabin order' })
  async getOrder(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.getManufacturerOrder(await this.manufacturerId(user), id);
  }

  @MemberAccess('requests.respond')
  @Patch('orders/:id/status')
  @ApiOperation({ summary: 'Advance a cabin order status' })
  async updateOrderStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCabinOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(
      await this.manufacturerId(user),
      id,
      dto.status,
      dto.cancellationReason,
      { shippingNote: dto.shippingNote, shippingEta: dto.shippingEta },
    );
  }
}
