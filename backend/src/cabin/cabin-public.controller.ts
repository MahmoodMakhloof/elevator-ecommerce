import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  UseGuards,
  UnprocessableEntityException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinPricingService } from './cabin-pricing.service';
import { CabinStandardCatalogService } from './cabin-standard-catalog.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { CabinDesignsService } from './cabin-designs.service';
import { QuoteCabinDto } from './dto/cabin-design.dto';
import { CabinMarketQuoteDto } from './dto/cabin-standard-catalog.dto';
import { ELEVATOR_TYPES, designProblem } from './elevator-types';
import { CABIN_STYLES } from './cabin-styles';

const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

/** Public Design-Your-Cabin endpoints — browse manufacturers, read catalog, get a price. */
@ApiTags('Cabin (public)')
@Controller('cabin')
export class CabinPublicController {
  constructor(
    private readonly catalogService: CabinCatalogService,
    private readonly pricingService: CabinPricingService,
    private readonly standardCatalog: CabinStandardCatalogService,
    private readonly marketPricing: CabinMarketPricingService,
    private readonly designsService: CabinDesignsService,
  ) {}

  // ── Standard catalog: what every customer designs against ──

  @Public()
  @Get('catalog')
  @ApiOperation({ summary: 'The standard cabin catalog — option groups and their options' })
  getStandardCatalog() {
    return this.standardCatalog.getPublicCatalog();
  }

  @Public()
  @Get('models')
  @ApiOperation({ summary: 'Standard cabin models a customer can start from' })
  listModels(@Query('type') type?: string, @Query('style') style?: string) {
    return this.standardCatalog.listPublicModels({ type, style });
  }

  @Public()
  @Get('elevator-types')
  @ApiOperation({ summary: 'Elevator types the studio supports, with their limits and presets' })
  listElevatorTypes() {
    return ELEVATOR_TYPES;
  }

  @Public()
  @Get('styles')
  @ApiOperation({ summary: 'Design styles used to group reference designs' })
  listStyles() {
    return CABIN_STYLES;
  }

  @Public()
  @Get('models/:id')
  @ApiOperation({ summary: 'One standard cabin model with its default selections' })
  getModel(@Param('id', ParseUUIDPipe) id: string) {
    return this.standardCatalog.getPublicModel(id);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('quote')
  @ApiOperation({
    summary: 'Price a design against the whole market',
    description:
      'Manufacturer-blind. Returns one locked price built from the worst cost in the ' +
      'assignment chain, so the price cannot move if a manufacturer later refuses.',
  })
  async marketQuote(@Body() dto: CabinMarketQuoteDto) {
    const problem = designProblem(dto);
    if (problem) throw new UnprocessableEntityException(problem);
    await this.designsService.assertLayoutFinishes(dto.layout);
    const quote = await this.marketPricing.quote(dto);
    return this.marketPricing.toPublicQuote(quote);
  }

  @Public()
  @Get('shared/:token')
  @ApiOperation({ summary: 'Read-only view of a shared cabin design — no auth, no owner/price/manufacturer' })
  getShared(@Param('token') token: string) {
    if (!SHARE_TOKEN_RE.test(token)) {
      throw new NotFoundException('This shared design does not exist or was unshared');
    }
    return this.designsService.getShared(token);
  }

  // ── Legacy per-manufacturer endpoints (retired once the promotion script has run) ──
  //
  // Admin-only (2026-09-21): `listManufacturers`/`getManufacturer` returned
  // the manufacturer's full identity (companyName, logo, city, governorate)
  // straight off TraderProfile, unauthenticated — the same disintermediation
  // leak Task 1 closed on GET /traders, just sitting under a different path.
  // No customer-facing feature calls this (frontend-client has zero
  // references; frontend-admin's cabin-factory screens use the separate
  // `/admin/cabin/manufacturers` routes).
  //
  // `manufacturers/:id/catalog` joined them on 2026-09-22: it embeds the same
  // `MANUFACTURER_PUBLIC_SELECT` block (companyName, companySlug, logo,
  // coverImage, city, governorate) next to the materials, so the earlier
  // claim that "the catalog/quote endpoints return materials/pricing, not
  // manufacturer identity" was true of the quote route only. Nothing in any
  // of the three frontends calls it (frontend-client designs against the
  // manufacturer-blind `/cabin/catalog`), so it follows its siblings rather
  // than losing the identity block that admin's own tooling reads.
  //
  // `POST manufacturers/:id/quote` joined them on 2026-09-25: it carries no
  // identity, but it returns the factory's manufacturerPrice, the platform
  // markup and the commission rate — the internal cost split the
  // manufacturer-blind `/cabin/quote` above exists to hide. No frontend calls it.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @Get('manufacturers')
  @ApiOperation({ summary: 'List active cabin manufacturers (admin only, legacy)' })
  listManufacturers() {
    return this.catalogService.listManufacturers();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @Get('manufacturers/:id')
  @ApiOperation({ summary: 'Get a cabin manufacturer (admin only, legacy)' })
  getManufacturer(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getManufacturer(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @Get('manufacturers/:id/catalog')
  @ApiOperation({
    summary: "Get a manufacturer's cabin catalog (materials, marble, doors, pricing) — admin only, legacy",
  })
  getCatalog(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getCatalog(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @Post('manufacturers/:id/quote')
  @ApiOperation({ summary: 'Price quote for a design against one manufacturer (admin only, legacy)' })
  quote(@Param('id', ParseUUIDPipe) id: string, @Body() dto: QuoteCabinDto) {
    return this.pricingService.quote(id, dto);
  }
}
