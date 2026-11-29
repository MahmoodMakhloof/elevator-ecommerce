import { chatIdFromWaId } from './whatsapp.env';
import { META_MEDIA_PREFIX } from './providers/meta-cloud.provider';

/**
 * The message shape the inbound pipeline (WhatsAppInboundService) reads. It
 * predates the Cloud API, so Meta's webhook is translated into it here and
 * nothing downstream changes.
 */
export interface InboundMessage {
  id: string;
  from: string;
  fromMe: false;
  body: string;
  hasMedia: boolean;
  media?: { url: string; mimetype: string };
  timestamp?: number;
  _data: { pushName?: string };
}

const MEDIA_TYPES = ['image', 'audio', 'video', 'document', 'sticker'] as const;

/** Text the customer typed or tapped, whatever the message type. */
function textOf(m: any): string {
  if (m?.type === 'text') return String(m.text?.body ?? '');
  if (m?.type === 'button') return String(m.button?.text ?? '');
  if (m?.type === 'interactive') {
    return String(m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '');
  }
  for (const t of MEDIA_TYPES) {
    if (m?.type === t) return String(m[t]?.caption ?? '');
  }
  return '';
}

/**
 * Every inbound customer message in a Cloud API webhook body, in order.
 * Delivery statuses, unknown shapes and other fields are ignored.
 */
export function inboundMessagesFromMeta(body: any): InboundMessage[] {
  if (body?.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) return [];
  const out: InboundMessage[] = [];
  for (const entry of body.entry) {
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      if (change?.field !== 'messages') continue;
      const value = change.value ?? {};
      const names = new Map<string, string>();
      for (const c of Array.isArray(value.contacts) ? value.contacts : []) {
        if (typeof c?.wa_id === 'string' && typeof c?.profile?.name === 'string') names.set(c.wa_id, c.profile.name);
      }
      for (const m of Array.isArray(value.messages) ? value.messages : []) {
        if (typeof m?.id !== 'string' || typeof m?.from !== 'string' || !/^\d{6,15}$/.test(m.from)) continue;
        const mediaType = MEDIA_TYPES.find((t) => m.type === t);
        const media = mediaType && typeof m[mediaType]?.id === 'string'
          ? { url: `${META_MEDIA_PREFIX}${m[mediaType].id}`, mimetype: String(m[mediaType].mime_type ?? '').split(';')[0] }
          : undefined;
        const pushName = names.get(m.from);
        out.push({
          id: m.id,
          from: chatIdFromWaId(m.from),
          fromMe: false,
          body: textOf(m),
          hasMedia: !!media,
          ...(media ? { media } : {}),
          ...(Number.isFinite(Number(m.timestamp)) ? { timestamp: Number(m.timestamp) } : {}),
          _data: pushName ? { pushName } : {},
        });
      }
    }
  }
  return out;
}
