import { ConflictException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { WHATSAPP_ENV, WhatsAppEnv, phoneFromChatId } from './whatsapp.env';
import { WhatsAppProvider, WhatsAppSessionStatus, normalizeSessionStatus } from './providers/whatsapp.provider';

export interface SessionView {
  status: WhatsAppSessionStatus;
  me: { id: string; phone: string | null; pushName: string | null } | null;
}

const CACHE_MS = 60_000;

/**
 * Whether the Cloud API number answers with the configured token, cached so
 * the outbox tick and the portals' polling do not hit the Graph API each time.
 * There is nothing to link or unlink: the number lives in Meta Business Manager.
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
      this.logger.warn(`WhatsApp status unavailable: ${(err as Error).message}`);
      view = { status: 'UNKNOWN', me: null };
    }
    this.cached = { view, at: Date.now() };
    return view;
  }

  async isWorking(): Promise<boolean> {
    return (await this.status()).status === 'WORKING';
  }

  /** The Montra number in digits, when the Cloud API number is reachable. */
  async montraNumber(): Promise<string | null> {
    const s = await this.status();
    return s.status === 'WORKING' ? s.me?.phone ?? null : null;
  }

  markStatus(status: unknown): void {
    const next = normalizeSessionStatus(status);
    this.cached = next === 'WORKING' || next === 'UNKNOWN' ? null : { view: { status: next, me: null }, at: Date.now() };
  }

  /** Re-checks the number now (the admin "connect" button). */
  async connect(): Promise<SessionView> {
    if (!this.env.enabled) throw new ServiceUnavailableException('WhatsApp channel is disabled (WHATSAPP_ENABLED)');
    return this.status(true);
  }

  qr(): never {
    throw new ConflictException('The WhatsApp Cloud API has no QR code: the number is managed in Meta Business Manager');
  }

  logout(): never {
    throw new ConflictException('The WhatsApp Cloud API number is managed in Meta Business Manager');
  }
}
