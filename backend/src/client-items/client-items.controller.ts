import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ClientItemsService } from './client-items.service';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';

/** Integer query param clamped to [min, max]; missing/NaN falls back. */
function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = raw === undefined || raw === '' ? NaN : parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

@ApiTags('Client Items (Public)')
@Controller('client/items')
export class ClientItemsController {
  constructor(private readonly clientItemsService: ClientItemsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all items with pricing (public)' })
  async findAll(
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('featured') featured?: string,
    @Query('brand') brand?: string,
    @Query('inStock') inStock?: string,
    @Query('sort') sort?: string,
  ) {
    // Every listed item runs a pricing-engine query, so the page size is
    // capped — an unbounded (or NaN) limit let one anonymous request price
    // the whole catalogue. Bulk consumers (the sitemap) use /sitemap below.
    return this.clientItemsService.findAll({
      categoryId,
      brand: brand?.slice(0, 100),
      search: search?.slice(0, 200),
      page: clampInt(page, 1, 1, 10_000),
      limit: clampInt(limit, 20, 1, 50),
      featured: featured === 'true',
      inStock: inStock === 'true',
      sort: sort === 'newest' ? 'newest' : 'recommended',
    });
  }

  @Public()
  @Get('sitemap')
  @ApiOperation({
    summary: 'Every active item as { id, slug, updatedAt } for the sitemap (public, no pricing)',
  })
  async sitemap() {
    return { items: await this.clientItemsService.findAllForSitemap() };
  }

  // Optional auth: a signed-in verified pro gets the discounted price checkout
  // will charge (pricing-engine/pro-discount.ts), so the cart and order agree.
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Post('availability')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check live stock availability for a set of cart lines (public)',
  })
  async checkAvailability(@Body() dto: CheckAvailabilityDto, @CurrentUser('id') userId?: string) {
    return {
      items: await this.clientItemsService.checkAvailability(dto.items, userId),
    };
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get item by SEO slug with pricing (public; pro price for signed-in verified pros)' })
  async findBySlug(
    @Param('slug') slug: string,
    @CurrentUser('id') userId?: string,
  ) {
    return this.clientItemsService.findBySlug(decodeURIComponent(slug), userId);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  @ApiOperation({ summary: 'Get item by ID with pricing (public; pro price for signed-in verified pros)' })
  async findOne(
    @Param('id') id: string,
    @CurrentUser('id') userId?: string,
  ) {
    return this.clientItemsService.findOne(id, userId);
  }
}

