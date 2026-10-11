import { Inject, Injectable, Logger } from '@nestjs/common';
import { WHATSAPP_ENV, WhatsAppEnv, phoneFromChatId } from '../whatsapp.env';
import { ProviderSession, QrCode, WhatsAppProvider, normalizeSessionStatus } from './whatsapp.provider';

const TIMEOUT_MS = 15_000;
/** Same cap as a web chat image (chat/image): nothing larger is read or sent to the model. */
export const MEDIA_MAX_BYTES = 6 * 1024 * 1024;

/**
 * The path of a WAHA media file from a payload's `media.url`. WAHA builds that
 * url from its own base URL (often localhost), so only the path is kept and the
 * request goes to WAHA_URL; anything outside /api/files/ is refused, so a
 * payload can never point the API key at another endpoint.
 */
export function wahaFilePath(url: string): string | null {
  if (typeof url !== 'string' || !url) return null;
  let pathname: string;
  try {
    pathname = new URL(url, 'http://waha.invalid').pathname;
  } catch {
    return null;
  }
  if (!/^\/api\/files\/[A-Za-z0-9._\-/@]+$/.test(pathname)) return null;
  if (pathname.split('/').some((seg) => seg === '..' || seg === '.')) return null;
  return pathname;
}

export class WahaError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

type FetchFn = typeof fetch;

/**
 * Self-hosted WAHA (GOWS engine) over its HTTP API. Constructing it performs
 * no I/O and needs no configuration, so the backend boots with WhatsApp off.
 */
@Injectable()
export class WahaProvider extends WhatsAppProvider {
  private readonly logger = new Logger(WahaProvider.name);
  /** Overridable in tests. */
  fetchImpl: FetchFn = (input, init) => fetch(input, init);

  constructor(@Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv) {
    super();
  }

  private get session() {
    return encodeURIComponent(this.env.session);
  }

  private async request<T = any>(
    method: string,
    path: string,
    body?: unknown,
    opts: { allow404?: boolean } = {},
  ): Promise<T | null> {
    if (!this.env.apiKey) throw new WahaError('WAHA_API_KEY is not set');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchImpl(`${this.env.wahaUrl}${path}`, {
        method,
        headers: {
          'X-Api-Key': this.env.apiKey,
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      if (res.status === 404 && opts.allow404) return null;
      const text = await res.text();
      if (!res.ok) {
        throw new WahaError(`WAHA ${method} ${path} → ${res.status}: ${text.slice(0, 300)}`, res.status);
      }
      if (!text) return {} as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        return {} as T;
      }
    } catch (err) {
      if (err instanceof WahaError) throw err;
      const e = err as Error;
      throw new WahaError(e.name === 'AbortError' ? `WAHA ${method} ${path} timed out` : `WAHA unreachable: ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }

  sessionConfig() {
    return {
      webhooks: [
        {
          url: this.env.webhookUrl,
          events: ['message', 'session.status'],
          hmac: { key: this.env.webhookSecret },
          retries: { policy: 'constant', delaySeconds: 2, attempts: 5 },
        },
      ],
      ignore: { status: true, groups: true, channels: true, broadcast: true },
      client: { deviceName: 'Montra' },
    };
  }

  async getSession(): Promise<ProviderSession> {
    const s = await this.request<any>('GET', `/api/sessions/${this.session}`, undefined, { allow404: true });
    if (!s) return { status: 'STOPPED', me: null };
    const me = s.me && typeof s.me.id === 'string' ? { id: s.me.id, pushName: s.me.pushName ?? null } : null;
    return { status: normalizeSessionStatus(s.status), me };
  }

  async ensureSession(): Promise<void> {
    if (!this.env.webhookSecret) throw new WahaError('WHATSAPP_WEBHOOK_SECRET is not set');
    const config = this.sessionConfig();
    const existing = await this.request<any>('GET', `/api/sessions/${this.session}`, undefined, { allow404: true });
    if (!existing) {
      await this.request('POST', '/api/sessions', { name: this.env.session, config, start: true });
      return;
    }
    await this.request('PUT', `/api/sessions/${this.session}`, { name: this.env.session, config });
    const status = normalizeSessionStatus((await this.getSession()).status);
    if (status === 'STOPPED') {
      await this.request('POST', `/api/sessions/${this.session}/start`);
    } else if (status === 'FAILED') {
      await this.restart();
    }
  }

  async getQr(): Promise<QrCode> {
    const r = await this.request<any>('GET', `/api/${this.session}/auth/qr`);
    return { mimetype: r?.mimetype ?? 'image/png', data: r?.data ?? '' };
  }

  async logout(): Promise<void> {
    await this.request('POST', `/api/sessions/${this.session}/logout`);
  }

  async restart(): Promise<void> {
    await this.request('POST', `/api/sessions/${this.session}/restart`);
  }

  async sendText(chatId: string, text: string): Promise<{ id: string | null }> {
    const r = await this.request<any>('POST', '/api/sendText', {
      session: this.env.session,
      chatId,
      text,
      linkPreview: false,
    });
    const raw = r?.id ?? r?.key?.id ?? null;
    const id = typeof raw === 'string' ? raw : typeof raw?._serialized === 'string' ? raw._serialized : null;
    return { id };
  }

  async sendSeen(chatId: string): Promise<void> {
    await this.request('POST', '/api/sendSeen', { session: this.env.session, chatId });
  }

  async startTyping(chatId: string): Promise<void> {
    await this.request('POST', '/api/startTyping', { session: this.env.session, chatId });
  }

  async stopTyping(chatId: string): Promise<void> {
    await this.request('POST', '/api/stopTyping', { session: this.env.session, chatId });
  }

  async resolvePhone(chatId: string): Promise<string | null> {
    const direct = phoneFromChatId(chatId);
    if (direct) return direct;
    if (!chatId.endsWith('@lid')) return null;
    try {
      const r = await this.request<any>('GET', `/api/${this.session}/lids/${encodeURIComponent(chatId)}`, undefined, {
        allow404: true,
      });
      return phoneFromChatId(r?.pn ?? null);
    } catch (err) {
      this.logger.debug(`LID lookup failed for ${chatId}: ${(err as Error).message}`);
      return null;
    }
  }

  async downloadMedia(url: string): Promise<{ data: Buffer } | null> {
    const path = wahaFilePath(url);
    if (!path) return null;
    if (!this.env.apiKey) throw new WahaError('WAHA_API_KEY is not set');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchImpl(`${this.env.wahaUrl}${path}`, {
        method: 'GET',
        headers: { 'X-Api-Key': this.env.apiKey },
        signal: controller.signal,
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new WahaError(`WAHA GET ${path} → ${res.status}`, res.status);
      if (Number(res.headers.get('content-length') ?? 0) > MEDIA_MAX_BYTES) return null;
      const data = Buffer.from(await res.arrayBuffer());
      return data.length > MEDIA_MAX_BYTES ? null : { data };
    } catch (err) {
      if (err instanceof WahaError) throw err;
      const e = err as Error;
      throw new WahaError(e.name === 'AbortError' ? `WAHA GET ${path} timed out` : `WAHA unreachable: ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
