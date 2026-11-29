/**
 * Everything Montra needs from a WhatsApp transport. The Meta WhatsApp Cloud
 * API implements it (MetaCloudProvider); tests use FakeWhatsAppProvider.
 *
 * The Cloud API has no "session" to link by QR: the number is registered once
 * in Meta Business Manager. `getSession` only reports whether the configured
 * number answers with the configured token.
 */
export type WhatsAppSessionStatus = 'WORKING' | 'FAILED' | 'UNKNOWN';

export const KNOWN_SESSION_STATUSES: WhatsAppSessionStatus[] = ['WORKING', 'FAILED', 'UNKNOWN'];

export function normalizeSessionStatus(s: unknown): WhatsAppSessionStatus {
  const v = String(s ?? '').toUpperCase() as WhatsAppSessionStatus;
  return KNOWN_SESSION_STATUSES.includes(v) ? v : 'UNKNOWN';
}

export interface ProviderSession {
  status: WhatsAppSessionStatus;
  /** The Montra number; `id` is a chat id such as `201234567890@c.us`. */
  me: { id: string; pushName: string | null } | null;
}

/** One approved message template and the values for its body placeholders. */
export interface TemplateMessage {
  name: string;
  /** Body parameters, in placeholder order ({{1}}, {{2}}, ...). */
  params?: string[];
  /**
   * Dynamic suffix for a URL button (the template defines the base URL), or
   * the code for an authentication template's copy-code button.
   */
  buttonParam?: string;
  /** Overrides the default template language. */
  lang?: string;
}

export abstract class WhatsAppProvider {
  abstract getSession(): Promise<ProviderSession>;
  /**
   * Free-form text. The Cloud API only delivers it within 24 hours of the
   * customer's last message; outside that window use sendTemplate.
   * Returns the provider message id when known.
   */
  abstract sendText(chatId: string, text: string): Promise<{ id: string | null }>;
  /** An approved template: the only way to start a conversation. */
  abstract sendTemplate(chatId: string, template: TemplateMessage): Promise<{ id: string | null }>;
  /** Marks an inbound message read (blue ticks). */
  abstract sendSeen(chatId: string, messageId?: string): Promise<void>;
  abstract startTyping(chatId: string, messageId?: string): Promise<void>;
  abstract stopTyping(chatId: string): Promise<void>;
  /** Phone digits for a chat id. */
  abstract resolvePhone(chatId: string): Promise<string | null>;
  /**
   * The bytes of an inbound media file, from the `media.url` stored with its
   * message (a `meta-media:<id>` reference). Null when the file is gone, too
   * large, or the reference is not one of ours; throws when the provider
   * cannot be reached.
   */
  abstract downloadMedia(url: string): Promise<{ data: Buffer } | null>;
}

/** Thrown when Meta refuses free-form text because the 24h window is closed. */
export class OutsideCustomerWindowError extends Error {
  constructor(message = 'WhatsApp 24-hour customer service window is closed; a template is required') {
    super(message);
  }
}
