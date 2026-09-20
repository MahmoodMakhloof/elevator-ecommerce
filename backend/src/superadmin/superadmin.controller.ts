import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PurgeTargetKind } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PurgeService } from './purge.service';
import { PurgeExecuteDto, PurgePreviewDto } from './dto/purge.dto';

@ApiTags('Superadmin')
@ApiBearerAuth()
@Controller('superadmin')
@UseGuards(JwtAuthGuard, SuperAdminGuard)
export class SuperadminController {
  constructor(private readonly purgeService: PurgeService) {}

  @Post('purge/preview')
  @ApiOperation({
    summary: 'Report what a purge would remove, and what makes it unsafe. Deletes nothing.',
  })
  preview(@Body() dto: PurgePreviewDto) {
    return this.purgeService.preview(dto.kind, dto.id, dto.mode);
  }

  @Post('purge/execute')
  @ApiOperation({ summary: 'Irreversibly purge, or anonymize, a target and its subtree' })
  execute(@Body() dto: PurgeExecuteDto, @CurrentUser() user: any) {
    return this.purgeService.execute(
      dto.kind,
      dto.id,
      dto.mode,
      dto.confirmationText,
      dto.force === true,
      { id: user.id, email: user.email },
    );
  }

  @Get('purge/audits')
  @ApiOperation({ summary: 'History of destructive operations, newest first' })
  audits(@Query('limit') limit?: string, @Query('kind') kind?: PurgeTargetKind) {
    const take = Math.min(Number(limit) > 0 ? Number(limit) : 50, 200);
    return this.purgeService.listAudits(take, kind);
  }

  @Get('purge/audits/:id/archive')
  @ApiOperation({ summary: 'The JSON snapshot taken before a hard purge' })
  archive(@Param('id') id: string) {
    return this.purgeService.archive(id);
  }
}
