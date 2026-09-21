import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WhatsAppAdminService } from './whatsapp-admin.service';
import {
  ListConversationsQueryDto,
  SetConversationModeDto,
  ThreadQueryDto,
  UpdateWhatsAppConfigDto,
  WhatsAppReplyDto,
} from './dto/whatsapp.dto';

@ApiTags('admin')
@Controller('admin/whatsapp')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class WhatsAppAdminController {
  constructor(private readonly admin: WhatsAppAdminService) {}

  @Get('status')
  @ApiOperation({ summary: 'WhatsApp connection, kill switches and today’s stats (Admin only)' })
  status() {
    return this.admin.status();
  }

  @Post('connect')
  @ApiOperation({ summary: 'Create/update and start the WhatsApp session (Admin only)' })
  connect() {
    return this.admin.connect();
  }

  @Get('qr')
  @ApiOperation({ summary: 'QR code to link the number; 409 unless status is SCAN_QR_CODE (Admin only)' })
  qr() {
    return this.admin.qr();
  }

  @Post('logout')
  @ApiOperation({ summary: 'Unlink the WhatsApp number (Admin only)' })
  logout() {
    return this.admin.logout();
  }

  @Patch('config')
  @ApiOperation({ summary: 'Update kill switches and caps (Admin only)' })
  updateConfig(@Body() dto: UpdateWhatsAppConfigDto) {
    return this.admin.updateConfig(dto);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List WhatsApp conversations (Admin only)' })
  conversations(@Query() q: ListConversationsQueryDto) {
    return this.admin.listConversations(q);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'Messages of a conversation, newest last; marks it read (Admin only)' })
  messages(@Param('id', ParseUUIDPipe) id: string, @Query() q: ThreadQueryDto) {
    return this.admin.thread(id, q);
  }

  @Post('conversations/:id/reply')
  @ApiOperation({ summary: 'Reply as an agent; takes the conversation over (Admin only)' })
  reply(@Param('id', ParseUUIDPipe) id: string, @Body() dto: WhatsAppReplyDto, @CurrentUser('id') userId: string) {
    return this.admin.reply(id, dto.text, userId);
  }

  @Patch('conversations/:id/mode')
  @ApiOperation({ summary: 'Hand a conversation to the bot or to a human (Admin only)' })
  setMode(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetConversationModeDto) {
    return this.admin.setMode(id, dto.mode);
  }
}
