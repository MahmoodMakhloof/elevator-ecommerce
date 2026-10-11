import {
  Controller,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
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
 * is the only authentication. Answers 200 once the message is durably stored
 * (processing runs afterwards), or 503 when it could not be stored, so WAHA
 * retries instead of the message being acknowledged and lost.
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
    // Awaits only the durable insert; processing is not awaited (WAHA retries on slow responses).
    try {
      await this.inbound.handleWebhook(req.body);
    } catch (err) {
      this.logger.error(`Could not store a WhatsApp webhook event, asking WAHA to retry: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Inbound event not stored; retry');
    }
    return { ok: true };
  }
}
