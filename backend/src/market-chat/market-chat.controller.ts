import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsInt, IsIn, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { SignMarketMediaInterceptor } from '../open-market/sign-media.interceptor';
import { MarketChatService } from './market-chat.service';
import { CHAT_MAX_ATTACHMENTS, CHAT_MAX_TEXT } from './market-chat';

const READ = { limit: 240, ttl: 60_000, name: 'market-chat-read' };
const WRITE = { limit: 90, ttl: 60_000, name: 'market-chat-write' };

class SendMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(CHAT_MAX_TEXT + 500)
  text?: string;

  /** Private market photo links (`url` of POST /market/files/photo). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CHAT_MAX_ATTACHMENTS + 2)
  @IsString({ each: true })
  attachments?: string[];
}

class ThreadsQueryDto {
  @IsOptional()
  @IsIn(['customer', 'trader'])
  side?: 'customer' | 'trader';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

class HistoryQueryDto {
  @IsOptional()
  @IsUUID()
  before?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

/**
 * Managed-market chat over REST: the fallback of the socket (same service, same rules) and what the apps
 * use to load the inbox and the history. Customers and traders share these routes; the thread's two parties
 * are the only ones who can open it (a stranger gets 404).
 */
@ApiTags('market-chat')
@Controller('market/chat')
@UseInterceptors(SignMarketMediaInterceptor)
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class MarketChatController {
  constructor(private readonly chat: MarketChatService) {}

  @Get('threads')
  @ApiOperation({ summary: 'My chat threads (as the customer and/or as the trader), newest message first, with unread counts' })
  threads(@CurrentUser() user: { id: string; role: string }, @Query() q: ThreadsQueryDto) {
    return this.chat.list(user, q);
  }

  @Get('unread')
  @ApiOperation({ summary: 'Unread chat messages per side (nav badge)' })
  unread(@CurrentUser() user: { id: string; role: string }) {
    return this.chat.unread(user);
  }

  @Post('offers/:offerId/thread')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Customer: open (or resume) the chat with the trader behind an offer of a MANAGED request' })
  open(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.chat.openForCustomer(userId, offerId);
  }

  @Get('threads/:id')
  @ApiOperation({ summary: 'One thread (counterpart label, unread, request headline)' })
  thread(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.threadMeta(id, user);
  }

  @Get('threads/:id/messages')
  @ApiOperation({ summary: 'Message history, oldest → newest within the page; `before` = id of the oldest message you have' })
  history(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Query() q: HistoryQueryDto) {
    return this.chat.history(id, user, q);
  }

  @Post('threads/:id/messages')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Send a message (text and/or private photo links). Contact details are masked.' })
  send(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return this.chat.send(id, user, dto);
  }

  @Post('threads/:id/read')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Mark the thread read on my side' })
  read(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.markRead(id, user);
  }
}

class AdminThreadsQueryDto {
  @IsOptional()
  @IsUUID()
  requestId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

/** Admin: read-only view of managed conversations (disputes) and the contact-exchange flags. */
@ApiTags('admin')
@Controller('admin/market-chat')
@UseInterceptors(SignMarketMediaInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class MarketChatAdminController {
  constructor(private readonly chat: MarketChatService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Mode switch card: the country mode, open requests per mode, chat totals' })
  summary(@Query('countryCode') countryCode?: string) {
    return this.chat.adminSummary(countryCode?.toUpperCase());
  }

  @Get('threads')
  @ApiOperation({ summary: 'Managed conversations (filter: requestId, userId)' })
  threads(@Query() q: AdminThreadsQueryDto) {
    return this.chat.adminThreads(q);
  }

  @Get('threads/:id/messages')
  @ApiOperation({ summary: 'A conversation, read-only: also the original text of masked messages and the sender ids' })
  messages(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Query() q: HistoryQueryDto) {
    return this.chat.history(id, user, q);
  }

  @Get('flags')
  @ApiOperation({ summary: 'Users who reached the masked-attempts threshold (market.chat.maskFlagThreshold) in the last 30 days' })
  flags() {
    return this.chat.adminFlags();
  }

  @Get('attempts/:userId')
  @ApiOperation({ summary: 'One user\'s masked attempts (newest first)' })
  attempts(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.chat.adminAttempts(userId);
  }
}
