import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { WhatsAppAdminService } from './whatsapp-admin.service';

/**
 * Photos and voice notes of the WhatsApp inbox, opened from the short-lived signed link the
 * thread endpoint hands an admin (an <img>/<audio> cannot send a token). Public route, the
 * signature is the credential; never cached.
 */
@ApiTags('admin')
@Controller('admin/whatsapp/media')
@Public()
@SkipThrottle()
export class WhatsAppMediaController {
  constructor(private readonly admin: WhatsAppAdminService) {}

  @Get(':exp/:sig/:messageId')
  @ApiOperation({ summary: 'Open an inbox photo / voice note from a signed link' })
  async open(@Param('exp') exp: string, @Param('sig') sig: string, @Param('messageId') messageId: string, @Res() res: Response) {
    const { file, mime } = await this.admin.openMedia(messageId, exp, sig);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (file.kind === 'redirect') return res.redirect(302, file.url);
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return res.sendFile(file.path);
  }
}
