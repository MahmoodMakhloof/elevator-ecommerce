import { ConflictException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { WHATSAPP_ENV, WhatsAppEnv, phoneFromChatId } from './whatsapp.env';
import { QrCode, WhatsAppProvider, WhatsAppSessionStatus, normalizeSessionStatus } from './providers/whatsapp.provider';

export interface SessionView {
  status: WhatsAppSessionStatus;
  me: { id: string; phone: string | null; pushName: string | null } | null;
}

const CACHE_MS = 10_000;

/**
 * The linked number's session state, cached briefly so the 3s outbox tick and
 * the trader portal's polling do not hammer WAHA. Webhook `session.status`
 * events invalidate the cache immediately.
 */
@Injectable()
export class WhatsAppSessionService {
  private readonly logger = new Logger(WhatsAppSessionService.name);
  private cached: { view: SessionView; at: number } | null = null;

  constructor(
    private readonly provider: WhatsAppProvider,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  get enabled(): boolean {
    return this.env.enabled;
  }

  async status(force = false): Promise<SessionView> {
    if (!this.env.enabled) return { status: 'UNKNOWN', me: null };
    if (!force && this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.view;
    let view: SessionView;
    try {
      const s = await this.provider.getSession();
      view = {
        status: s.status,
        me: s.me ? { id: s.me.id, phone: phoneFromChatId(s.me.id), pushName: s.me.pushName ?? null } : null,
      };
    } catch (err) {
      this.logger.warn(`WhatsApp session status unavailable: ${(err as Error).message}`);
      view = { status: 'UNKNOWN', me: null };
    }
    this.cached = { view, at: Date.now() };
    return view;
  }

  async isWorking(): Promise<boolean> {
    return (await this.status()).status === 'WORKING';
  }

  /** The Montra number in digits, when the session is linked and working. */
  async montraNumber(): Promise<string | null> {
    const s = await this.status();
    return s.status === 'WORKING' ? s.me?.phone ?? null : null;
  }

  /** From a `session.status` webhook. */
  markStatus(status: unknown): void {
    const next = normalizeSessionStatus(status);
    // WORKING: re-read on next use to pick up the linked number (`me`).
    // Anything else: stop sending right away, without waiting for the cache.
    this.cached = next === 'WORKING' || next === 'UNKNOWN' ? null : { view: { status: next, me: null }, at: Date.now() };
  }

  private requireEnabled() {
    if (!this.env.enabled) throw new ServiceUnavailableException('WhatsApp channel is disabled (WHATSAPP_ENABLED)');
  }

  async connect(): Promise<SessionView> {
    this.requireEnabled();
    try {
      await this.provider.ensureSession();
    } catch (err) {
      throw new ServiceUnavailableException(`Could not start the WhatsApp session: ${(err as Error).message}`);
    }
    return this.status(true);
  }

  async qr(): Promise<QrCode> {
    this.requireEnabled();
    const s = await this.status(true);
    if (s.status !== 'SCAN_QR_CODE') {
      throw new ConflictException(`No QR code: session status is ${s.status}`);
    }
    try {
      return await this.provider.getQr();
    } catch (err) {
      throw new ServiceUnavailableException(`Could not fetch the QR code: ${(err as Error).message}`);
    }
  }

  async logout(): Promise<SessionView> {
    this.requireEnabled();
    try {
      await this.provider.logout();
    } catch (err) {
      throw new ServiceUnavailableException(`Could not log out: ${(err as Error).message}`);
    }
    return this.status(true);
  }
}
