import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PurgeTargetKind } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PurgeService } from './purge.service';
import { LeftoversService } from './leftovers.service';
import { AdminAccountsService } from './admin-accounts.service';
import { TotpService } from '../auth/totp/totp.service';
import { CleanLeftoversDto, PURGE_TARGETS, PurgeExecuteDto, PurgePreviewDto } from './dto/purge.dto';
import { CreateAdminDto, UpdateAdminStatusDto } from './dto/admin-account.dto';

@ApiTags('Superadmin')
@ApiBearerAuth()
@Controller('superadmin')
@UseGuards(JwtAuthGuard, SuperAdminGuard)
export class SuperadminController {
  constructor(
    private readonly purgeService: PurgeService,
    private readonly leftovers: LeftoversService,
    private readonly adminAccounts: AdminAccountsService,
    private readonly totp: TotpService,
  ) {}

  @Get('admins')
  @ApiOperation({ summary: 'Every admin account, with its active and superadmin state' })
  listAdmins() {
    return this.adminAccounts.list();
  }

  @Post('admins')
  @ApiOperation({ summary: 'Create an admin account. Never grants the superadmin flag.' })
  createAdmin(@Body() dto: CreateAdminDto, @CurrentUser() user: any) {
    return this.adminAccounts.create(dto, { id: user.id, email: user.email });
  }

  @Patch('admins/:id/status')
  @ApiOperation({ summary: 'Activate or deactivate an admin, revoking their live sessions' })
  setAdminStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAdminStatusDto,
    @CurrentUser() user: any,
  ) {
    return this.adminAccounts.setActive(id, dto.isActive, { id: user.id, email: user.email });
  }

  @Post('admins/:id/totp/reset')
  @HttpCode(200)
  @ApiOperation({ summary: "Reset another admin's two-factor (lost device). Ends their sessions; audited in the activity log." })
  resetAdminTotp(@Param('id') id: string, @CurrentUser() user: any) {
    return this.totp.resetFor(id, { id: user.id, email: user.email });
  }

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

  @Get('purge/targets')
  @ApiOperation({ summary: 'Find purge targets by name, email, phone or order number' })
  targets(@Query('kind') kind: string, @Query('q') q?: string, @Query('limit') limit?: string) {
    if (!PURGE_TARGETS.includes(kind as PurgeTargetKind)) {
      throw new BadRequestException('kind must be TRADER, USER or ORDER');
    }
    const take = Math.min(Number(limit) > 0 ? Number(limit) : 20, 50);
    return this.purgeService.searchTargets(kind as PurgeTargetKind, (q ?? '').slice(0, 100), take);
  }

  @Get('purge/leftovers')
  @ApiOperation({ summary: 'What earlier permanent deletes left behind, by kind. Deletes nothing.' })
  previewLeftovers() {
    return this.leftovers.preview();
  }

  @Post('purge/leftovers/clean')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete those leftovers, keeping an archive. Refused when there is more than the operator saw.' })
  cleanLeftovers(@Body() dto: CleanLeftoversDto, @CurrentUser() user: any) {
    return this.leftovers.clean(dto.seen, { id: user.id, email: user.email });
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
