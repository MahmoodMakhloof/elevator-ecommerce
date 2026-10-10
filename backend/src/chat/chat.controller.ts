import { Controller, Post, Get, Body, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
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

@ApiTags('Chat')
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly analyticsService: ChatAnalyticsService,
  ) {}

  @Post('message')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Send a chat message; get a reply with recommended parts and proposed actions' })
  sendMessage(@CurrentUser('id') userId: string | undefined, @Body() dto: ChatMessageDto) {
    return this.chatService.sendMessage({
      userId,
      conversationId: dto.conversationId,
      messages: dto.messages,
      summary: dto.summary,
      recentProducts: dto.recentProducts?.map((p) => ({ name: p.name, slug: p.slug ?? null })),
    });
  }

  @Post('image')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 6 * 1024 * 1024, // 6MB cap
        files: 1,
        // text + history + conversationId + summary + recentProducts. history is
        // ≤50 turns × 2000 chars plus JSON framing, so 128KB per field is generous but bounded.
        fields: 5,
        fieldSize: 128 * 1024,
        parts: 6,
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
    @CurrentUser('id') userId: string | undefined,
    @UploadedFile() file: Express.Multer.File,
    @Body('text') text?: string,
    @Body('history') history?: string,
    @Body('conversationId') conversationId?: string,
    @Body('summary') summary?: string,
    @Body('recentProducts') recentProductsRaw?: string,
  ) {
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

    return this.chatService.sendMessage({ userId, conversationId, messages, summary: summaryForService, recentProducts });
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
