import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SearchConsoleQueryDto, SearchConsoleSyncDto } from './dto/search-console.dto';
import { SearchConsoleService } from './search-console.service';

@ApiTags('admin/seo')
@Controller('admin/seo/search-console')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminSearchConsoleController {
  constructor(private readonly gsc: SearchConsoleService) {}

  @Get('status')
  @ApiOperation({ summary: 'Is the Search Console pull running, and how fresh is the data' })
  status() {
    return this.gsc.status();
  }

  @Get('pages')
  @ApiOperation({ summary: 'Pages that bring customers: clicks/impressions vs requests, sign-ups and deals' })
  pages(@Query() q: SearchConsoleQueryDto) {
    return this.gsc.pagesReport(q);
  }

  @Get('gaps')
  @ApiOperation({ summary: 'Keywords we show up for without a good page' })
  gaps(@Query() q: SearchConsoleQueryDto) {
    return this.gsc.gapsReport(q);
  }

  @Post('sync')
  @ApiOperation({ summary: 'Pull the last N days now (backfill, up to 90)' })
  sync(@Body() dto: SearchConsoleSyncDto) {
    return this.gsc.sync(dto.days ?? 30);
  }
}
