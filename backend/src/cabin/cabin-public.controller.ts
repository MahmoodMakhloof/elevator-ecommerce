import { Controller, Get, Post, Param, Body, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinPricingService } from './cabin-pricing.service';
import { CabinStandardCatalogService } from './cabin-standard-catalog.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { QuoteCabinDto } from './dto/cabin-design.dto';
import { CabinMarketQuoteDto } from './dto/cabin-standard-catalog.dto';

/** Public Design-Your-Cabin endpoints — browse manufacturers, read catalog, get a price. */
@ApiTags('Cabin (public)')
@Controller('cabin')
export class CabinPublicController {
  constructor(
    private readonly catalogService: CabinCatalogService,
    private readonly pricingService: CabinPricingService,
    private readonly standardCatalog: CabinStandardCatalogService,
    private readonly marketPricing: CabinMarketPricingService,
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
  listModels() {
    return this.standardCatalog.listPublicModels();
  }

  @Public()
  @Get('models/:id')
  @ApiOperation({ summary: 'One standard cabin model with its default selections' })
  getModel(@Param('id', ParseUUIDPipe) id: string) {
    return this.standardCatalog.getPublicModel(id);
  }

  @Public()
  @Post('quote')
  @ApiOperation({
    summary: 'Price a design against the whole market',
    description:
      'Manufacturer-blind. Returns one locked price built from the worst cost in the ' +
      'assignment chain, so the price cannot move if a manufacturer later refuses.',
  })
  async marketQuote(@Body() dto: CabinMarketQuoteDto) {
    const quote = await this.marketPricing.quote(dto);
    return this.marketPricing.toPublicQuote(quote);
  }

  // ── Legacy per-manufacturer endpoints (retired once the promotion script has run) ──

  @Public()
  @Get('manufacturers')
  @ApiOperation({ summary: 'List active cabin manufacturers' })
  listManufacturers() {
    return this.catalogService.listManufacturers();
  }

  @Public()
  @Get('manufacturers/:id')
  @ApiOperation({ summary: 'Get a cabin manufacturer' })
  getManufacturer(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getManufacturer(id);
  }

  @Public()
  @Get('manufacturers/:id/catalog')
  @ApiOperation({ summary: "Get a manufacturer's cabin catalog (materials, marble, doors, pricing)" })
  getCatalog(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getCatalog(id);
  }

  @Public()
  @Post('manufacturers/:id/quote')
  @ApiOperation({ summary: 'Authoritative price quote for a design against a manufacturer' })
  quote(@Param('id', ParseUUIDPipe) id: string, @Body() dto: QuoteCabinDto) {
    return this.pricingService.quote(id, dto);
  }
}
