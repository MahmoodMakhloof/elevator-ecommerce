import { Controller, Get, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { PublicRequestTeaser, toPublicRequestTeaser } from './public-request.view';

@ApiTags('Open market (public)')
@Controller('public/market/requests')
export class PublicRequestController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Public-safe teaser of a part request (share links); details stay owner/trader-only' })
  async teaser(@Param('id', new ParseUUIDPipe()) id: string): Promise<PublicRequestTeaser> {
    const r = await this.prisma.partRequest.findFirst({
      where: { id, hiddenAt: null },
      select: {
        id: true,
        reference: true,
        status: true,
        offersCount: true,
        createdAt: true,
        category: { select: { id: true, slug: true, name: true, nameAr: true } },
        country: { select: { code: true, nameAr: true, nameEn: true } },
      },
    });
    if (!r) throw new NotFoundException('Request not found');
    return toPublicRequestTeaser(r);
  }
}
