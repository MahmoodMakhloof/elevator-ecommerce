import { createHmac } from 'crypto';

/**
 * Builds Meta WhatsApp Cloud API webhook bodies for e2e tests, and signs them
 * the way Meta does (X-Hub-Signature-256: sha256=<hmac of the raw body>).
 * Chat ids stay in Montra's `<digits>@c.us` form on the test side.
 */
export const META_WA_ENV_KEYS = ['WHATSAPP_ENABLED', 'META_WA_APP_SECRET', 'META_WA_ACCESS_TOKEN', 'META_WA_PHONE_NUMBER_ID'];

export interface MetaInbound {
  /** `201234567890@c.us` or bare digits. */
  from: string;
  /** WhatsApp message id (wamid). */
  id: string;
  text?: string;
  /** An inbound image: `meta-media:<mediaId>` is what the provider is asked for. */
  image?: { mediaId: string; mimeType: string; caption?: string };
  pushName?: string;
  timestamp?: number;
}

export function metaWebhookBody(msg: MetaInbound): string {
  const waId = msg.from.replace(/@c\.us$/, '');
  const message: Record<string, unknown> = {
    id: msg.id,
    from: waId,
    timestamp: String(msg.timestamp ?? 1),
  };
  if (msg.image) {
    message.type = 'image';
    message.image = { id: msg.image.mediaId, mime_type: msg.image.mimeType, ...(msg.image.caption ? { caption: msg.image.caption } : {}) };
  } else {
    message.type = 'text';
    message.text = { body: msg.text ?? '' };
  }
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba-e2e',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '201000000000', phone_number_id: 'pn-e2e' },
              contacts: msg.pushName ? [{ wa_id: waId, profile: { name: msg.pushName } }] : [],
              messages: [message],
            },
          },
        ],
      },
    ],
  });
}

export function metaSignature(raw: string, appSecret: string): string {
  return `sha256=${createHmac('sha256', appSecret).update(raw).digest('hex')}`;
}
