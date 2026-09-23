/**
 * WhatsApp channel configuration from the environment.
 *
 * Reading never throws: with none of these variables set the backend boots
 * normally and the whole channel stays dormant (`enabled: false`). Missing
 * secrets only surface as errors when an admin actually tries to connect.
 */
export const WHATSAPP_ENV = Symbol('WHATSAPP_ENV');

/** WAHA session name; one number per deployment. */
export const WHATSAPP_SESSION = 'default';

export interface WhatsAppEnv {
  enabled: boolean;
  wahaUrl: string;
  apiKey: string;
  webhookSecret: string;
  webhookUrl: string;
  clientUrl: string;
  traderUrl: string;
  session: string;
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

export function readWhatsAppEnv(env: NodeJS.ProcessEnv = process.env): WhatsAppEnv {
  return {
    enabled: String(env.WHATSAPP_ENABLED ?? '').trim().toLowerCase() === 'true',
    wahaUrl: trimSlash(env.WAHA_URL || 'http://waha:3000'),
    apiKey: env.WAHA_API_KEY || '',
    webhookSecret: env.WHATSAPP_WEBHOOK_SECRET || '',
    webhookUrl: env.WHATSAPP_WEBHOOK_URL || 'http://backend:4422/api/v1/whatsapp/webhook',
    clientUrl: trimSlash(env.FRONTEND_CLIENT_URL || 'https://montralift.com'),
    traderUrl: trimSlash(env.FRONTEND_TRADER_URL || 'https://trader.montralift.com'),
    session: WHATSAPP_SESSION,
  };
}

/** `201234567890@c.us` → `201234567890`; anything else → null. */
export function phoneFromChatId(chatId: string | null | undefined): string | null {
  if (!chatId) return null;
  const m = /^(\d{6,15})@(c\.us|s\.whatsapp\.net)$/.exec(chatId.trim());
  return m ? m[1] : null;
}
