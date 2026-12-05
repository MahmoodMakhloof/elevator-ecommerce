import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative. Derived from `html` when omitted. */
  text?: string;
}

export interface MailResult {
  sent: boolean;
  messageId?: string;
  reason?: string;
}

/**
 * Transactional email over plain SMTP.
 *
 * Deliberately provider-agnostic: SendGrid, Mailgun, Resend, SES and Gmail all
 * speak SMTP, so switching providers is env config and never touches a call
 * site. Set SMTP_HOST/PORT/USER/PASS and MAIL_FROM.
 *
 * Nothing here ever throws into its caller. A bounced notification must not
 * fail the business operation that triggered it — an order must still be
 * placed if the confirmation email cannot be delivered. Callers get
 * `{ sent: false, reason }` and the failure is logged.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter | null;
  private readonly from: string;

  constructor() {
    const host = process.env.SMTP_HOST?.trim();
    this.from =
      process.env.MAIL_FROM?.trim() || 'Montra <no-reply@montralift.com>';

    if (!host) {
      this.transporter = null;
      return;
    }

    // Empty = unset: the compose files pass every SMTP_* as `${VAR:-}`.
    const port = parseInt(process.env.SMTP_PORT?.trim() || '587', 10) || 587;
    // Implicit TLS is port 465; 587 and 2525 use STARTTLS. SMTP_SECURE
    // overrides for hosts that do not follow the convention.
    const secureEnv = process.env.SMTP_SECURE?.trim();
    const secure = secureEnv ? secureEnv === 'true' : port === 465;

    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user ? { auth: { user, pass } } : {}),
    });
  }

  /** True when an SMTP host is configured and a transport was built. */
  get isConfigured(): boolean {
    return this.transporter !== null;
  }

  onModuleInit(): void {
    if (this.isConfigured) return;

    // Loud on purpose. An unconfigured mailer silently breaks account
    // recovery, which is exactly how the reset flow shipped dead before.
    const message =
      'SMTP is not configured (SMTP_HOST unset) — password-reset links, ' +
      'invoices and order notifications will NOT be delivered. ' +
      'Set SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/MAIL_FROM.';

    if (process.env.NODE_ENV === 'production') {
      this.logger.error(message);
    } else {
      this.logger.warn(message);
    }
  }

  async send(message: MailMessage): Promise<MailResult> {
    // Phone-only accounts (WhatsApp OTP sign-in) have no email address.
    if (!message.to) {
      return { sent: false, reason: 'No recipient address' };
    }
    if (!this.transporter) {
      // Not an error at the call site: in local development mail is simply
      // off. The startup log above already reported it.
      this.logger.warn(
        `Dropped "${message.subject}" to ${message.to}: SMTP is not configured`,
      );
      return { sent: false, reason: 'SMTP is not configured' };
    }

    try {
      const info = await this.transporter.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text ?? stripHtml(message.html),
      });
      return { sent: true, messageId: info?.messageId };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to send "${message.subject}" to ${message.to}: ${reason}`,
      );
      return { sent: false, reason };
    }
  }
}

/** Crude but adequate text alternative — improves deliverability scores. */
function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
