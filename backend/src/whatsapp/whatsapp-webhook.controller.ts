import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { timingSafeEqual } from 'crypto';
import { Public } from '../common/decorators/public.decorator';
import { WhatsAppInboundService } from './whatsapp-inbound.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { verifyWebhookHmac } from './hmac';
import { inboundMessagesFromMeta } from './meta-webhook';

const sameString = (a: string, b: string) => {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Meta WhatsApp Cloud API → Montra. Anonymous (Meta holds no JWT), so the
 * X-Hub-Signature-256 HMAC over the raw body is the only authentication.
 * Answers 200 once every message is durably stored (processing runs
 * afterwards), or 503 when one could not be stored, so Meta retries instead of
 * the message being acknowledged and lost.
 */
@ApiExcludeController()
@Controller('whatsapp')
@Public()
@SkipThrottle()
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    private readonly inbound: WhatsAppInboundService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  /** Meta's one-time subscription check: echo hub.challenge when the token matches. */
  @Get('webhook')
  @Header('Content-Type', 'text/plain')
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    if (!this.env.enabled) throw new NotFoundException();
    if (mode !== 'subscribe' || !this.env.verifyToken || typeof token !== 'string' || !sameString(token, this.env.verifyToken)) {
      throw new ForbiddenException();
    }
    return String(challenge ?? '');
  }

  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>) {
    if (!this.env.enabled) throw new NotFoundException();
    if (!verifyWebhookHmac(req.rawBody, req.headers['x-hub-signature-256'], this.env.appSecret)) {
      this.logger.warn('Rejected WhatsApp webhook with a missing or invalid signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }
    // Awaits only the durable inserts; processing is not awaited (Meta retries on slow responses).
    try {
      for (const payload of inboundMessagesFromMeta(req.body)) {
        await this.inbound.handleWebhook({ event: 'message', payload });
      }
    } catch (err) {
      this.logger.error(`Could not store a WhatsApp webhook event, asking Meta to retry: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Inbound event not stored; retry');
    }
    return { ok: true };
  }
}
