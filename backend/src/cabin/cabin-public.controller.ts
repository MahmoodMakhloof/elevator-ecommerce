import { Controller, Get, Post, Param, Body, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinPricingService } from './cabin-pricing.service';
import { QuoteCabinDto } from './dto/cabin-design.dto';

/** Public Design-Your-Cabin endpoints — browse manufacturers, read catalog, get a price. */
@ApiTags('Cabin (public)')
@Controller('cabin')
export class CabinPublicController {
  constructor(
    private readonly catalogService: CabinCatalogService,
    private readonly pricingService: CabinPricingService,
  ) {}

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
