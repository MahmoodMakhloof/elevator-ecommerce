import { Controller, HttpCode, Inject, Logger, NotFoundException, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { WhatsAppInboundService } from './whatsapp-inbound.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { verifyWebhookHmac } from './hmac';

/**
 * WAHA → Montra. Anonymous (WAHA holds no JWT), so the HMAC over the raw body
 * is the only authentication. Answers 200 immediately; the work is queued.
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

  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>) {
    if (!this.env.enabled) throw new NotFoundException();
    if (!verifyWebhookHmac(req.rawBody, req.headers['x-webhook-hmac'], this.env.webhookSecret)) {
      this.logger.warn('Rejected WhatsApp webhook with a missing or invalid HMAC');
      throw new UnauthorizedException('Invalid webhook signature');
    }
    // Scheduled, not awaited to completion: WAHA retries on slow responses.
    await this.inbound.handleWebhook(req.body);
    return { ok: true };
  }
}
