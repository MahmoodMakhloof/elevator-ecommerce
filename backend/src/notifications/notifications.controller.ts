import { Controller, Get, Patch, Param, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MemberAccess } from '../business/member-access';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('notifications')
@Controller('notifications')
// RolesGuard only adds the team-member path: with X-Business-Id an ACTIVE SALES /
// ACCOUNTS member reads the business inbox filtered by role (business/notice-audience.ts).
@UseGuards(JwtAuthGuard, RolesGuard)
@MemberAccess('inbox.read')
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /** Roles with no inbox (or a trader account missing its profile) get 403. */
  private assertInbox(user: any) {
    const ok =
      user?.role === 'ADMIN' ||
      user?.role === 'CUSTOMER' ||
      user?.role === 'FINANCE' ||
      ((user?.role === 'TRADER' || user?.role === 'CABIN_MANUFACTURER') && !!user?.traderProfile?.id);
    if (!ok) throw new ForbiddenException('Notification account unavailable');
  }

  @Get()
  @ApiOperation({ summary: 'Get notifications for current user' })
  findAll(
    @CurrentUser() user: any,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    this.assertInbox(user);
    return this.notificationsService.findAll(user, unreadOnly === 'true');
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notifications count' })
  async getUnreadCount(@CurrentUser() user: any) {
    this.assertInbox(user);
    const count = await this.notificationsService.getUnreadCount(user);
    return { count };
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  markAsRead(@Param('id') id: string, @CurrentUser() user: any) {
    this.assertInbox(user);
    return this.notificationsService.markAsRead(id, user);
  }

  @Patch('mark-all-read')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllAsRead(@CurrentUser() user: any) {
    this.assertInbox(user);
    return this.notificationsService.markAllAsRead(user);
  }
}
