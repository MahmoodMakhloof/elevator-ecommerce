import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  PUBLIC_REVIEW_WHERE,
  PUBLIC_TRADER_WHERE,
  PublicTraderView,
  toPublicTraderView,
} from './public-trader.view';

const RECENT_REVIEWS = 10;
const SITEMAP_LIMIT = 5000;

/**
 * Public trader profiles for SEO (storefront /traders/[slug]). Data shape and
 * privacy rules: ./public-trader.view.ts. Under /public/traders so it cannot
 * collide with the admin `GET /traders/:id`.
 */
@ApiTags('Traders (public)')
@Controller('public/traders')
export class PublicTraderController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Slugs of public trader profiles (sitemap)' })
  async list(): Promise<{ slug: string; updatedAt: Date }[]> {
    const rows = await this.prisma.traderProfile.findMany({
      where: { ...PUBLIC_TRADER_WHERE },
      select: { companySlug: true, updatedAt: true },
      orderBy: [{ ratingCount: 'desc' }, { createdAt: 'asc' }],
      take: SITEMAP_LIMIT,
    });
    return rows.map((r) => ({ slug: r.companySlug, updatedAt: r.updatedAt }));
  }

  @Public()
  @Get(':slug')
  @ApiOperation({ summary: 'Public trader profile by slug or id (no contact details)' })
  async get(@Param('slug') slugOrId: string): Promise<PublicTraderView> {
    const key = String(slugOrId ?? '').slice(0, 200);
    const trader = await this.prisma.traderProfile.findFirst({
      where: { ...PUBLIC_TRADER_WHERE, OR: [{ companySlug: key }, { id: key }] },
      select: {
        id: true,
        companySlug: true,
        companyName: true,
        logo: true,
        description: true,
        descriptionAr: true,
        countryCode: true,
        rating: true,
        ratingCount: true,
        isVerified: true,
        isFoundingTrader: true,
        createdAt: true,
        countryRef: { select: { code: true, nameAr: true, nameEn: true } },
        interestCategories: {
          select: { category: { select: { id: true, slug: true, name: true, nameAr: true, isActive: true } } },
          take: 30,
        },
      },
    });
    if (!trader) throw new NotFoundException('Trader not found');
    const reviews = await this.prisma.review.findMany({
      where: { traderId: trader.id, ...PUBLIC_REVIEW_WHERE },
      select: { rating: true, comment: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: RECENT_REVIEWS,
    });
    return toPublicTraderView(trader, reviews);
  }
}
