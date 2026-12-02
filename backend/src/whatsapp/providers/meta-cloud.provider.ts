import { Inject, Injectable, Logger } from '@nestjs/common';
import { WHATSAPP_ENV, WhatsAppEnv, chatIdFromWaId, phoneFromChatId } from '../whatsapp.env';
import {
  OutsideCustomerWindowError,
  ProviderSession,
  TemplateMessage,
  WhatsAppProvider,
} from './whatsapp.provider';

const TIMEOUT_MS = 15_000;
/** Same cap as a web chat image (chat/image): nothing larger is read or sent to the model. */
export const MEDIA_MAX_BYTES = 6 * 1024 * 1024;

/** How inbound media is referenced in stored payloads (see meta-webhook.ts). */
export const META_MEDIA_PREFIX = 'meta-media:';

/** `meta-media:1234567890` → `1234567890`; anything else → null. */
export function metaMediaId(url: string): string | null {
  if (typeof url !== 'string' || !url.startsWith(META_MEDIA_PREFIX)) return null;
  const id = url.slice(META_MEDIA_PREFIX.length);
  return /^\d{1,32}$/.test(id) ? id : null;
}

/**
 * Meta error codes that mean "free-form text is not allowed right now":
 * 131047 re-engagement (24h window closed), 131026 undeliverable.
 */
const WINDOW_CLOSED_CODES = new Set([131047]);

export class MetaCloudError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: number,
  ) {
    super(message);
  }
}

type FetchFn = typeof fetch;

/**
 * Meta WhatsApp Cloud API. Constructing it performs no I/O and needs no
 * configuration, so the backend boots with WhatsApp off.
 */
@Injectable()
export class MetaCloudProvider extends WhatsAppProvider {
  private readonly logger = new Logger(MetaCloudProvider.name);
  /** Overridable in tests. */
  fetchImpl: FetchFn = (input, init) => fetch(input, init);

  constructor(@Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv) {
    super();
  }

  private requireConfig() {
    if (!this.env.accessToken) throw new MetaCloudError('META_WA_ACCESS_TOKEN is not set');
    if (!this.env.phoneNumberId) throw new MetaCloudError('META_WA_PHONE_NUMBER_ID is not set');
  }

  private async request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    this.requireConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchImpl(`${this.env.graphUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.env.accessToken}`,
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      if (!res.ok) {
        const code = Number(json?.error?.code) || undefined;
        const msg = json?.error?.message ?? text.slice(0, 300);
        if (code && WINDOW_CLOSED_CODES.has(code)) throw new OutsideCustomerWindowError(msg);
        throw new MetaCloudError(`Meta ${method} ${path} → ${res.status}: ${msg}`, res.status, code);
      }
      return json as T;
    } catch (err) {
      if (err instanceof MetaCloudError || err instanceof OutsideCustomerWindowError) throw err;
      const e = err as Error;
      throw new MetaCloudError(
        e.name === 'AbortError' ? `Meta ${method} ${path} timed out` : `Meta unreachable: ${e.message}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private toWaId(chatId: string): string {
    const phone = phoneFromChatId(chatId) ?? (/^\d{6,15}$/.test(chatId) ? chatId : null);
    if (!phone) throw new MetaCloudError(`Not a WhatsApp chat id: ${chatId}`);
    return phone;
  }

  async getSession(): Promise<ProviderSession> {
    try {
      const r = await this.request<any>(
        'GET',
        `/${encodeURIComponent(this.env.phoneNumberId)}?fields=display_phone_number,verified_name`,
      );
      const digits = String(r?.display_phone_number ?? '').replace(/\D/g, '');
      return {
        status: 'WORKING',
        me: digits ? { id: chatIdFromWaId(digits), pushName: r?.verified_name ?? null } : null,
      };
    } catch (err) {
      this.logger.warn(`WhatsApp Cloud API status check failed: ${(err as Error).message}`);
      return { status: 'FAILED', me: null };
    }
  }

  private async sendMessage(chatId: string, message: Record<string, unknown>) {
    const r = await this.request<any>('POST', `/${encodeURIComponent(this.env.phoneNumberId)}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: this.toWaId(chatId),
      ...message,
    });
    const id = r?.messages?.[0]?.id;
    return { id: typeof id === 'string' ? id : null };
  }

  async sendText(chatId: string, text: string) {
    return this.sendMessage(chatId, { type: 'text', text: { body: text, preview_url: true } });
  }

  async sendTemplate(chatId: string, t: TemplateMessage) {
    const components: any[] = [];
    if (t.params?.length) {
      components.push({ type: 'body', parameters: t.params.map((text) => ({ type: 'text', text })) });
    }
    if (t.buttonParam) {
      components.push({
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: t.buttonParam }],
      });
    }
    return this.sendMessage(chatId, {
      type: 'template',
      template: {
        name: t.name,
        language: { code: t.lang || this.env.templateLang },
        ...(components.length ? { components } : {}),
      },
    });
  }

  async sendSeen(_chatId: string, messageId?: string): Promise<void> {
    if (!messageId) return;
    await this.request('POST', `/${encodeURIComponent(this.env.phoneNumberId)}/messages`, {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    });
  }

  /** The Cloud API's typing indicator rides on a read receipt of the inbound message. */
  async startTyping(_chatId: string, messageId?: string): Promise<void> {
    if (!messageId) return;
    await this.request('POST', `/${encodeURIComponent(this.env.phoneNumberId)}/messages`, {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
      typing_indicator: { type: 'text' },
    });
  }

  /** Clears on its own when the reply is sent (or after 25 seconds). */
  async stopTyping(): Promise<void> {
    return;
  }

  async resolvePhone(chatId: string): Promise<string | null> {
    return phoneFromChatId(chatId);
  }

  async downloadMedia(url: string): Promise<{ data: Buffer } | null> {
    const id = metaMediaId(url);
    if (!id) return null;
    let meta: any;
    try {
      meta = await this.request<any>('GET', `/${id}`);
    } catch (err) {
      if (err instanceof MetaCloudError && err.status === 404) return null;
      throw err;
    }
    if (Number(meta?.file_size ?? 0) > MEDIA_MAX_BYTES) return null;
    const fileUrl: string | undefined = meta?.url;
    // Media is served from Meta's CDN only; never send the token anywhere else.
    if (!fileUrl || !/^https:\/\/([a-z0-9-]+\.)*(fbsbx|facebook|whatsapp)\.(com|net)\//i.test(fileUrl)) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchImpl(fileUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.env.accessToken}` },
        signal: controller.signal,
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new MetaCloudError(`Meta media download → ${res.status}`, res.status);
      if (Number(res.headers.get('content-length') ?? 0) > MEDIA_MAX_BYTES) return null;
      const data = Buffer.from(await res.arrayBuffer());
      return data.length > MEDIA_MAX_BYTES ? null : { data };
    } catch (err) {
      if (err instanceof MetaCloudError) throw err;
      const e = err as Error;
      throw new MetaCloudError(e.name === 'AbortError' ? 'Meta media download timed out' : `Meta unreachable: ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
