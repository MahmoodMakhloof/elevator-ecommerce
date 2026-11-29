/**
 * WhatsApp channel configuration from the environment (Meta WhatsApp Cloud API).
 *
 * Reading never throws: with none of these variables set the backend boots
 * normally and the whole channel stays dormant (`enabled: false`). Missing
 * secrets only surface as errors when a message is actually sent.
 */
export const WHATSAPP_ENV = Symbol('WHATSAPP_ENV');

export interface WhatsAppEnv {
  enabled: boolean;
  /** Graph API base, e.g. https://graph.facebook.com/v21.0 */
  graphUrl: string;
  /** System-user access token with whatsapp_business_messaging. */
  accessToken: string;
  /** The Montra number's Phone Number ID (not the phone itself). */
  phoneNumberId: string;
  /** App secret: verifies X-Hub-Signature-256 on webhooks. */
  appSecret: string;
  /** Echoed back during Meta's GET webhook verification. */
  verifyToken: string;
  /** Language code the approved templates were created in. */
  templateLang: string;
  clientUrl: string;
  traderUrl: string;
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

export function readWhatsAppEnv(env: NodeJS.ProcessEnv = process.env): WhatsAppEnv {
  const version = (env.META_WA_API_VERSION || 'v21.0').trim();
  return {
    enabled: String(env.WHATSAPP_ENABLED ?? '').trim().toLowerCase() === 'true',
    graphUrl: trimSlash(env.META_WA_GRAPH_URL || `https://graph.facebook.com/${version}`),
    accessToken: env.META_WA_ACCESS_TOKEN || '',
    phoneNumberId: env.META_WA_PHONE_NUMBER_ID || '',
    appSecret: env.META_WA_APP_SECRET || '',
    verifyToken: env.META_WA_VERIFY_TOKEN || '',
    templateLang: env.META_WA_TEMPLATE_LANG || 'ar',
    clientUrl: trimSlash(env.FRONTEND_CLIENT_URL || 'https://montralift.com'),
    traderUrl: trimSlash(env.FRONTEND_TRADER_URL || 'https://trader.montralift.com'),
  };
}

/**
 * Chats are keyed `<digits>@c.us` throughout Montra (the format predates the
 * Cloud API, which uses bare `wa_id` digits); the provider converts at the edge.
 */
export function chatIdFromWaId(waId: string): string {
  return `${waId}@c.us`;
}

/** `201234567890@c.us` → `201234567890`; anything else → null. */
export function phoneFromChatId(chatId: string | null | undefined): string | null {
  if (!chatId) return null;
  const m = /^(\d{6,15})@(c\.us|s\.whatsapp\.net)$/.exec(chatId.trim());
  return m ? m[1] : null;
}
