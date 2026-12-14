import { Injectable, Logger } from '@nestjs/common';
import { WhatsAppProvider } from '../../whatsapp/providers/whatsapp.provider';
import { WhatsAppEnv } from '../../whatsapp/whatsapp.env';
import { chatIdFromE164 } from '../../common/phone/international-phone';
import { whatsappLang } from '../../i18n/i18n';
import { SmsConfig, linkNoteText, linkSmsText, otpSmsText, readSmsConfig, sendSms } from './sms-provider';

export type OtpChannelName = 'whatsapp' | 'sms';
/** What the code is for; `erp_link` adds clear wording (linking an external system, not to be shared). */
export type OtpPurpose = 'login' | 'erp_link';

/** One way of delivering a sign-in code. */
export interface OtpChannel {
  readonly name: OtpChannelName;
  /** Configured and allowed to send right now. */
  isEnabled(): boolean;
  /** Throws when the provider refused or could not be reached. */
  send(phoneE164: string, code: string, locale?: string | null, purpose?: OtpPurpose): Promise<void>;
}

/** Approved authentication template (copy-code button). */
export const OTP_TEMPLATE = 'montra_otp';

/** The original channel: Meta's authentication template. */
export class WhatsAppOtpChannel implements OtpChannel {
  readonly name = 'whatsapp' as const;

  constructor(
    private readonly provider: WhatsAppProvider,
    private readonly env: WhatsAppEnv,
  ) {}

  isEnabled(): boolean {
    return this.env.enabled;
  }

  async send(phoneE164: string, code: string, locale?: string | null, purpose: OtpPurpose = 'login'): Promise<void> {
    const chatId = chatIdFromE164(phoneE164);
    await this.provider.sendTemplate(chatId, {
      name: OTP_TEMPLATE,
      params: [code],
      buttonParam: code,
      lang: whatsappLang(locale),
    });
    if (purpose === 'erp_link') {
      // The approved template body is fixed, so the purpose goes in a follow-up note (best effort:
      // free text only reaches the user inside WhatsApp's service window).
      await this.provider.sendText(chatId, linkNoteText(locale)).catch(() => undefined);
    }
  }
}

/** The fallback: SMS through the provider configured in env (see sms-provider.ts). */
@Injectable()
export class SmsOtpChannel implements OtpChannel {
  readonly name = 'sms' as const;
  private readonly logger = new Logger(SmsOtpChannel.name);
  private readonly config: SmsConfig | null;
  /** Overridable in tests. */
  fetchImpl: typeof fetch = (input, init) => fetch(input, init);

  constructor() {
    this.config = readSmsConfig();
    if (process.env.SMS_PROVIDER && !this.config) {
      this.logger.warn('SMS_PROVIDER is set but its settings are incomplete: SMS sign-in codes stay off.');
    }
  }

  isEnabled(): boolean {
    return this.config !== null;
  }

  async send(phoneE164: string, code: string, locale?: string | null, purpose: OtpPurpose = 'login'): Promise<void> {
    if (!this.config) throw new Error('SMS is not configured');
    const text = purpose === 'erp_link' ? linkSmsText(code, locale) : otpSmsText(code, locale);
    await sendSms(this.config, phoneE164, text, code, this.fetchImpl);
  }
}
