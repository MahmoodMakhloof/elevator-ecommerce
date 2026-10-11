/**
 * Everything Montra needs from a WhatsApp transport. WAHA implements it today;
 * a Meta Cloud API adapter can replace it later without touching the inbox,
 * bot or notifier.
 */
export type WhatsAppSessionStatus = 'STOPPED' | 'STARTING' | 'SCAN_QR_CODE' | 'WORKING' | 'FAILED' | 'UNKNOWN';

export const KNOWN_SESSION_STATUSES: WhatsAppSessionStatus[] = [
  'STOPPED',
  'STARTING',
  'SCAN_QR_CODE',
  'WORKING',
  'FAILED',
  'UNKNOWN',
];

export function normalizeSessionStatus(s: unknown): WhatsAppSessionStatus {
  const v = String(s ?? '').toUpperCase() as WhatsAppSessionStatus;
  return KNOWN_SESSION_STATUSES.includes(v) ? v : 'UNKNOWN';
}

export interface ProviderSession {
  status: WhatsAppSessionStatus;
  /** The linked account; `id` is a chat id such as `201234567890@c.us`. */
  me: { id: string; pushName: string | null } | null;
}

export interface QrCode {
  mimetype: string;
  /** base64 */
  data: string;
}

export abstract class WhatsAppProvider {
  abstract getSession(): Promise<ProviderSession>;
  /** Create or update the session (webhook, ignore rules) and start it. */
  abstract ensureSession(): Promise<void>;
  abstract getQr(): Promise<QrCode>;
  abstract logout(): Promise<void>;
  abstract restart(): Promise<void>;
  /** Returns the provider message id when known. */
  abstract sendText(chatId: string, text: string): Promise<{ id: string | null }>;
  abstract sendSeen(chatId: string): Promise<void>;
  abstract startTyping(chatId: string): Promise<void>;
  abstract stopTyping(chatId: string): Promise<void>;
  /** Phone digits for a chat id (`@c.us` directly, `@lid` via the provider). */
  abstract resolvePhone(chatId: string): Promise<string | null>;
  /**
   * The bytes of an inbound media file, from the `media.url` of its message.
   * Null when the file is gone, too large, or the url is not one of the
   * provider's own files; throws when the provider cannot be reached.
   */
  abstract downloadMedia(url: string): Promise<{ data: Buffer } | null>;
}
