import { Body, Controller, Delete, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateSpendDto, GrowthKpiQueryDto, SpendQueryDto } from './dto/growth-kpis.dto';
import { buildGrowthWorkbook } from './growth-export';
import { GrowthKpisService } from './growth-kpis.service';

@ApiTags('admin/growth')
@Controller('admin/growth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminGrowthKpisController {
  constructor(private readonly kpis: GrowthKpisService) {}

  @Get('kpis')
  @ApiOperation({ summary: 'Growth dashboard: fast-offer rate, first-offer time, sources, cost, traders' })
  report(@Query() q: GrowthKpiQueryDto) {
    return this.kpis.report(q);
  }

  @Get('export')
  @ApiOperation({ summary: 'The same numbers as an Excel workbook' })
  async export(@Query() q: GrowthKpiQueryDto, @Res() res: Response) {
    const report = await this.kpis.report(q);
    const file = buildGrowthWorkbook(report);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="growth-${report.window.from}_${report.window.to}.xlsx"`,
      'Content-Length': file.length,
    });
    res.end(file);
  }

  @Get('spend')
  @ApiOperation({ summary: 'Campaign spend entries' })
  listSpend(@Query() q: SpendQueryDto) {
    return this.kpis.listSpend(q.countryCode);
  }

  @Post('spend')
  @ApiOperation({ summary: 'Record campaign spend (cost per request is derived from it)' })
  createSpend(@CurrentUser('id') adminId: string, @Body() dto: CreateSpendDto) {
    return this.kpis.createSpend(adminId, dto);
  }

  @Delete('spend/:id')
  @ApiOperation({ summary: 'Remove a mistyped spend entry' })
  removeSpend(@Param('id') id: string) {
    return this.kpis.removeSpend(id);
  }
}
