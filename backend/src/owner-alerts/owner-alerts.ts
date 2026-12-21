/**
 * Owner alerts on Telegram (owner 2026-12-21: «اي اشعارات مهمة تجيلي ع تليجرام انا كصاحب البيزنس»).
 * Pure helpers: config, message text, splitting. The service (owner-alerts.service.ts) reads the events.
 */

export interface TelegramConfig { token: string; chatIds: string[] }

/** TELEGRAM_BOT_TOKEN (secret) + TELEGRAM_OWNER_CHAT_ID (one id, or several comma-separated). Null = off. */
export function readTelegramConfig(env: NodeJS.ProcessEnv = process.env): TelegramConfig | null {
  const token = (env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const chatIds = (env.TELEGRAM_OWNER_CHAT_ID ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^-?\d{3,20}$/.test(s));
  return /^\d{5,15}:[A-Za-z0-9_-]{20,}$/.test(token) && chatIds.length ? { token, chatIds } : null;
}

export type OwnerEventKind =
  | 'ADMIN_NOTICE'
  | 'SIGNUP'
  | 'PART_REQUEST'
  | 'ORDER'
  | 'SERVICE_JOB'
  | 'TENDER'
  | 'CABIN_ORDER'
  | 'SUPPORT'
  | 'PARTNER_APPLICATION'
  | 'VERIFICATION';

export interface OwnerEvent {
  /** Unique across kinds («KIND:id»), used to never send twice. */
  key: string;
  kind: OwnerEventKind;
  at: Date;
  title: string;
  detail?: string | null;
  link?: string | null;
}

export const KIND_ICON: Record<OwnerEventKind, string> = {
  ADMIN_NOTICE: '⚠️',
  SIGNUP: '👤',
  PART_REQUEST: '🔩',
  ORDER: '🛒',
  SERVICE_JOB: '🛠️',
  TENDER: '📑',
  CABIN_ORDER: '🛗',
  SUPPORT: '🆘',
  PARTNER_APPLICATION: '🤝',
  VERIFICATION: '🪪',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Relative admin links become absolute on the admin host; anything else is kept only if https. */
export function absoluteLink(link: string | null | undefined, adminBase: string): string | null {
  if (!link) return null;
  if (link.startsWith('/')) return `${adminBase.replace(/\/+$/, '')}${link}`;
  return /^https:\/\//.test(link) ? link : null;
}

/** One HTML-formatted line block per event (Telegram parse_mode HTML). */
export function formatEvent(e: OwnerEvent): string {
  const lines = [`${KIND_ICON[e.kind]} <b>${esc(clip(e.title, 200))}</b>`];
  if (e.detail) lines.push(esc(clip(e.detail.replace(/\s+/g, ' ').trim(), 300)));
  if (e.link) lines.push(`<a href="${esc(e.link)}">افتح</a>`);
  return lines.join('\n');
}

/** Events → messages under Telegram's 4096-character limit, oldest first, several events per message. */
export function packMessages(events: OwnerEvent[], limit = 3800): string[] {
  const out: string[] = [];
  let cur = '';
  for (const e of [...events].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const block = formatEvent(e);
    if (cur && cur.length + block.length + 2 > limit) {
      out.push(cur);
      cur = '';
    }
    cur = cur ? `${cur}\n\n${block}` : block;
  }
  if (cur) out.push(cur);
  return out;
}

/** Keys already sent, newest kept (bounded), so overlapping polls never send twice. */
export function rememberSent(previous: string[], added: string[], max = 500): string[] {
  const all = [...previous.filter((k) => !added.includes(k)), ...added];
  return all.slice(Math.max(0, all.length - max));
}
