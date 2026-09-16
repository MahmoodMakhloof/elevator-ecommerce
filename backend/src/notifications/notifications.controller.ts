import { Controller, Get, Patch, Param, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Get notifications for current user' })
  findAll(
    @CurrentUser() user: any,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    if (user.role !== 'ADMIN' && user.role !== 'CUSTOMER' && !user.traderProfile?.id) throw new ForbiddenException('Notification account unavailable');
    const userId = user.role === 'CUSTOMER' ? user.id : undefined;
    const traderId =
      user.role === 'TRADER' || user.role === 'CABIN_MANUFACTURER'
        ? user.traderProfile?.id
        : undefined;
    return this.notificationsService.findAll(
      userId,
      traderId,
      unreadOnly === 'true',
      user.role === 'ADMIN' ? user.id : undefined,
    );
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notifications count' })
  async getUnreadCount(@CurrentUser() user: any) {
    if (user.role !== 'ADMIN' && user.role !== 'CUSTOMER' && !user.traderProfile?.id) throw new ForbiddenException('Notification account unavailable');
    const userId = user.role === 'CUSTOMER' ? user.id : undefined;
    const traderId =
      user.role === 'TRADER' || user.role === 'CABIN_MANUFACTURER'
        ? user.traderProfile?.id
        : undefined;
    const count = await this.notificationsService.getUnreadCount(userId, traderId, user.role === 'ADMIN' ? user.id : undefined);
    return { count };
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  markAsRead(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role !== 'ADMIN' && user.role !== 'CUSTOMER' && !user.traderProfile?.id) throw new ForbiddenException('Notification account unavailable');
    const userId = user.role === 'CUSTOMER' ? user.id : undefined;
    const traderId =
      user.role === 'TRADER' || user.role === 'CABIN_MANUFACTURER'
        ? user.traderProfile?.id
        : undefined;
    return this.notificationsService.markAsRead(id, userId, traderId, user.role === 'ADMIN' ? user.id : undefined);
  }

  @Patch('mark-all-read')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllAsRead(@CurrentUser() user: any) {
    if (user.role !== 'ADMIN' && user.role !== 'CUSTOMER' && !user.traderProfile?.id) throw new ForbiddenException('Notification account unavailable');
    const userId = user.role === 'CUSTOMER' ? user.id : undefined;
    const traderId =
      user.role === 'TRADER' || user.role === 'CABIN_MANUFACTURER'
        ? user.traderProfile?.id
        : undefined;
    return this.notificationsService.markAllAsRead(userId, traderId, user.role === 'ADMIN' ? user.id : undefined);
  }
}

