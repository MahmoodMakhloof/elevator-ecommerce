import { Controller, Delete, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AccountLinkService } from './account-link.service';

/** The account owner sees and revokes the systems linked to their account (frontend-client → الحساب → التطبيقات المرتبطة). */
@ApiTags('account')
@ApiBearerAuth()
@Controller('account/linked-apps')
@UseGuards(JwtAuthGuard)
export class LinkedAppsController {
  constructor(private readonly links: AccountLinkService) {}

  @Get()
  @ApiOperation({ summary: 'External systems linked to my account' })
  list(@CurrentUser('id') userId: string) {
    return this.links.listMine(userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Disconnect one of them' })
  revoke(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.links.revokeMine(userId, id);
  }
}
