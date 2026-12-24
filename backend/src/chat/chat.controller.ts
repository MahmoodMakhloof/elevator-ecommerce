import { Controller, Post, Get, Body, Headers, Param, HttpCode, HttpStatus, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { CHAT_MAX_TURNS, CHAT_TURN_MAX_CHARS, ChatMessageDto } from './dto/chat-message.dto';
import { ChatAnalyticsService } from './analytics/chat-analytics.service';
import { detectImageMime } from './upload/image-magic';
import { MAX_INCOMING_SUMMARY_CHARS, sanitizeRecentProducts } from './memory/memory-block';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { AccountToolsService, CartLine } from './agent/account-tools.service';
import { isAccountRole } from './agent/account-tools';
import type { AccountUser } from './agent/account-tools.service';
import { agentLocale } from './agent/agent-copy';
import { CHAT_ACTIONS_THROTTLE, CHAT_USER_THROTTLE, parseCartField } from './agent/chat-request';

type ChatUser = { id: string; role?: string; traderProfile?: unknown; isActive?: boolean } | undefined;

@ApiTags('Chat')
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly analyticsService: ChatAnalyticsService,
    private readonly accountTools: AccountToolsService,
  ) {}

  /**
   * The interface language, and the signed-in user's account tools for this turn (none for guests and
   * for roles without account tools). Bound to the JWT user: the model never names whose data.
   */
  private async agentFor(user: ChatUser, locale: 'ar' | 'en', cart: CartLine[], businessId?: string) {
    if (!user?.id) return { locale };
    const actor = await this.accountTools.resolveActor(user, businessId);
    if (!actor) return { locale };
    const account = { role: actor.role, memberRole: actor.member?.role ?? null };
    if (!isAccountRole(actor.role)) return { account, locale };
    // A member acting for a business never sends the device cart (business tools only).
    return { account, locale, channelTools: this.accountTools.forUser(actor, { locale, cart: actor.member ? [] : cart }) };
  }

  /** The confirming actor: same resolution as the chat turn (X-Business-Id for team members). */
  private async actorOrThrow(user: { id: string; role: string }, businessId?: string): Promise<AccountUser> {
    return (await this.accountTools.resolveActor(user, businessId)) ?? { id: user.id, role: user.role };
  }

  @Post('message')
  @Public()
  @UseGuards(OptionalJwtAuthGuard, UserThrottleGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UserThrottle(CHAT_USER_THROTTLE)
  @ApiOperation({ summary: 'Send a chat message; get a reply with recommended parts, cards and proposed actions' })
  async sendMessage(@CurrentUser() user: ChatUser, @Body() dto: ChatMessageDto, @Headers('x-business-id') businessId?: string) {
    return this.chatService.sendMessage({
      userId: user?.id,
      conversationId: dto.conversationId,
      messages: dto.messages,
      summary: dto.summary,
      recentProducts: dto.recentProducts?.map((p) => ({ name: p.name, slug: p.slug ?? null })),
      ...(await this.agentFor(user, agentLocale(dto.locale), dto.cart ?? [], businessId)),
    });
  }

  /** «تأكيد» on a confirm card: the only way a confirm-required assistant action executes. */
  @Post('actions/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, UserThrottleGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UserThrottle(CHAT_ACTIONS_THROTTLE)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Confirm an action the assistant prepared (place order, cancel, post request, reveal, send offer…)' })
  async confirmAction(@CurrentUser() user: { id: string; role: string }, @Param('id') id: string, @Headers('x-business-id') businessId?: string) {
    return this.accountTools.confirmAction(await this.actorOrThrow(user, businessId), id);
  }

  /** «إلغاء» on a confirm card: nothing is executed. */
  @Post('actions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, UserThrottleGuard)
  @UserThrottle(CHAT_ACTIONS_THROTTLE)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dismiss an action the assistant prepared' })
  async cancelAction(@CurrentUser() user: { id: string; role: string }, @Param('id') id: string, @Headers('x-business-id') businessId?: string) {
    return this.accountTools.cancelAction(await this.actorOrThrow(user, businessId), id);
  }

  @Post('image')
  @Public()
  @UseGuards(OptionalJwtAuthGuard, UserThrottleGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UserThrottle(CHAT_USER_THROTTLE)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 6 * 1024 * 1024, // 6MB cap
        files: 1,
        // text + history + conversationId + summary + recentProducts + locale + cart. history is
        // ≤50 turns × 2000 chars plus JSON framing, so 128KB per field is generous but bounded.
        fields: 7,
        fieldSize: 128 * 1024,
        parts: 8,
      },
      fileFilter: (_req, file, cb) => {
        const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (allowed.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new BadRequestException(`Only ${allowed.join(', ')} images are allowed`), false);
        }
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Send an image of a part; get a reply with matching parts' })
  async sendImage(
    @CurrentUser() user: ChatUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('text') text?: string,
    @Body('history') history?: string,
    @Body('conversationId') conversationId?: string,
    @Body('summary') summary?: string,
    @Body('recentProducts') recentProductsRaw?: string,
    @Body('locale') localeRaw?: string,
    @Body('cart') cartRaw?: string,
    @Headers('x-business-id') businessId?: string,
  ) {
    const userId = user?.id;
    const cart = parseCartField(cartRaw);
    if (cart === null) throw new BadRequestException('cart must be a JSON array of { itemId, quantity }');
    if (!file) {
      throw new BadRequestException('image file is required');
    }
    // The fileFilter above only saw the client-declared mimetype. Trust the
    // bytes: reject anything that is not really an image, and forward the
    // detected type so the LLM never receives a spoofed one.
    const detectedMime = detectImageMime(file.buffer);
    if (!detectedMime) {
      throw new BadRequestException('Only JPEG, PNG, WEBP or GIF images are allowed');
    }
    if (summary !== undefined && (typeof summary !== 'string' || summary.length > MAX_INCOMING_SUMMARY_CHARS)) {
      throw new BadRequestException(`summary must be a string of at most ${MAX_INCOMING_SUMMARY_CHARS} characters`);
    }
    // Multipart convention: an absent field means the client does not take part in
    // the memory protocol (undefined -> no summarization). An empty field, or the
    // literal 'null'/'undefined' a naive form client stringifies, means it opted in
    // with no summary yet (null). Those literals are never summary text.
    const summaryForService: string | null | undefined =
      summary === undefined ? undefined : ['', 'null', 'undefined'].includes(summary) ? null : summary;
    let recentProducts: { name: string; slug: string | null }[] = [];
    if (recentProductsRaw) {
      try {
        recentProducts = sanitizeRecentProducts(JSON.parse(recentProductsRaw));
      } catch {
        throw new BadRequestException('recentProducts must be valid JSON');
      }
    }

    // Multipart fields arrive unvalidated (no DTO), so enforce the ChatTurnDto
    // contract by hand: same caps as the JSON endpoint, all checked before any
    // DB or LLM work. A repeated field arrives as an array and is rejected.
    if (text !== undefined && (typeof text !== 'string' || text.length > CHAT_TURN_MAX_CHARS)) {
      throw new BadRequestException(`text must be a string of at most ${CHAT_TURN_MAX_CHARS} characters`);
    }
    if (conversationId !== undefined && typeof conversationId !== 'string') {
      throw new BadRequestException('conversationId must be a string');
    }

    let priorTurns: { role: 'user' | 'model'; text: string }[] = [];
    if (history) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(history);
      } catch {
        throw new BadRequestException('history must be valid JSON');
      }
      if (!Array.isArray(parsed)) {
        throw new BadRequestException('history must be a JSON array of turns');
      }
      // history + the new image turn must fit ChatMessageDto.messages.
      // Model turns are safe to accept: ChatService replaces the history with
      // the stored record for signed-in users, as it does for the JSON endpoint.
      if (parsed.length > CHAT_MAX_TURNS - 1) {
        throw new BadRequestException(`history must contain at most ${CHAT_MAX_TURNS - 1} turns`);
      }
      for (const turn of parsed) {
        if (
          !turn ||
          typeof turn !== 'object' ||
          (turn.role !== 'user' && turn.role !== 'model') ||
          typeof turn.text !== 'string' ||
          turn.text.length > CHAT_TURN_MAX_CHARS
        ) {
          throw new BadRequestException(
            `history turns must be { role: "user" | "model", text: string (max ${CHAT_TURN_MAX_CHARS} chars) }`,
          );
        }
      }
      priorTurns = parsed.map((t: { role: 'user' | 'model'; text: string }) => ({ role: t.role, text: t.text }));
    }

    const messages = [
      ...priorTurns,
      {
        role: 'user' as const,
        text: text ?? '',
        image: { mimeType: detectedMime, data: file.buffer.toString('base64') },
      },
    ];

    return this.chatService.sendMessage({
      userId,
      conversationId,
      messages,
      summary: summaryForService,
      recentProducts,
      ...(await this.agentFor(user, agentLocale(localeRaw), cart, businessId)),
    });
  }

  @Get('analytics')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Chat analytics: overview + top search queries (admin only)' })
  async analytics() {
    const [overview, topQueries] = await Promise.all([
      this.analyticsService.getOverview(),
      this.analyticsService.getTopSearchQueries(10),
    ]);
    return { overview, topQueries };
  }
}
