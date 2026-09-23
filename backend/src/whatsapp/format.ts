/**
 * Pure formatting for the WhatsApp channel: the web chatbot answers in a small
 * HTML subset, WhatsApp only understands its own lightweight markup.
 *
 * Supplier identity never reaches this file (the chat tools strip it at the
 * source); `formatBotReply` also whitelists the part fields it prints, so a
 * future field added to ChatPart cannot leak by accident.
 */

/** WhatsApp's own limit is ~65k, but long walls of text read as spam. */
export const MAX_MESSAGE_CHARS = 3500;
export const MAX_PARTS_IN_REPLY = 4;

export interface FormattablePart {
  itemId: string;
  name: string;
  nameAr?: string | null;
  price: number;
  slug?: string | null;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, ent: string) => {
    if (ent[0] === '#') {
      const code = ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      const ch = String.fromCodePoint(code);
      return ch === ' ' ? ' ' : ch;
    }
    const v = ENTITIES[ent.toLowerCase()];
    return v ?? m;
  });
}

function wrap(marker: string) {
  return (_m: string, _tag: string, inner: string) => {
    const t = inner.trim();
    if (!t) return inner;
    const lead = inner.match(/^\s*/)?.[0] ?? '';
    const trail = inner.match(/\s*$/)?.[0] ?? '';
    return `${lead}${marker}${t}${marker}${trail}`;
  };
}

/** HTML subset → WhatsApp text (`*bold*`, `_italic_`, `• ` bullets). */
export function htmlToWhatsApp(html: string): string {
  let s = String(html ?? '');
  s = s.replace(/\r\n?/g, '\n');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/p\s*>/gi, '\n\n').replace(/<p(\s[^>]*)?>/gi, '');
  s = s.replace(/<li(\s[^>]*)?>/gi, '\n• ').replace(/<\/li\s*>/gi, '');
  s = s.replace(/<\/?(ul|ol)(\s[^>]*)?>/gi, '\n');
  s = s.replace(/<(i|em)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi, wrap('_'));
  s = s.replace(/<(b|strong)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi, wrap('*'));
  s = s.replace(/<[^>]*>/g, '');
  s = decodeEntities(s);
  s = s.replace(/[ \t ]+/g, ' ');
  s = s
    .split('\n')
    .map((line) => line.trim())
    .join('\n');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/** Hard cap: never send more than MAX_MESSAGE_CHARS characters. */
export function capMessage(text: string, max = MAX_MESSAGE_CHARS): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd().padEnd(max - 1, ' ') + '…';
}

function trimBase(url: string): string {
  return url.replace(/\/+$/, '');
}

function formatPrice(price: number): string {
  const n = Number(price);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function productLink(part: Pick<FormattablePart, 'itemId' | 'slug'>, clientUrl: string): string {
  const key = part.slug && part.slug.trim() ? part.slug.trim() : part.itemId;
  return `${trimBase(clientUrl)}/items/${encodeURIComponent(key)}`;
}

/** The AI reply plus up to 4 recommended parts, each with a storefront link. */
export function formatBotReply(replyHtml: string, parts: FormattablePart[], clientUrl: string): string {
  const text = htmlToWhatsApp(replyHtml);
  const lines = (parts ?? []).slice(0, MAX_PARTS_IN_REPLY).map((p) => {
    const name = (p.nameAr && p.nameAr.trim()) || p.name;
    return `• ${name} — ${formatPrice(p.price)} ج.م\n  ${productLink(p, clientUrl)}`;
  });
  if (!lines.length) return capMessage(text);

  // Keep every link intact: truncate the prose, never the product list.
  const list = lines.join('\n');
  const room = MAX_MESSAGE_CHARS - list.length - 2;
  if (room <= 0) return capMessage(list);
  const prose = text.length > room ? capMessage(text, room) : text;
  return capMessage(prose ? `${prose}\n\n${list}` : list);
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Only links on Montra's own domain may travel in a proactive message. */
function safeLink(link: string | null | undefined, traderUrl: string): string | null {
  if (!link) return null;
  const l = link.trim();
  if (!l) return null;
  if (l.startsWith('/') && !l.startsWith('//')) return `${trimBase(traderUrl)}${l}`;
  if (!/^https?:\/\//i.test(l)) return null;
  const host = hostOf(l);
  const own = hostOf(traderUrl);
  if (!host || !own) return null;
  const root = own.split('.').slice(-2).join('.');
  return host === own || host === root || host.endsWith(`.${root}`) ? l : null;
}

/** `🔔 *title*\nmessage\nlink` — at most one link, always ours. */
export function formatNotification(
  n: { title: string; message: string; link?: string | null },
  traderUrl: string,
): string {
  // The title is already wrapped in *bold*: drop its own markup rather than nest it.
  const title = htmlToWhatsApp(String(n.title ?? '').replace(/<[^>]*>/g, '')).replace(/\n+/g, ' ');
  const message = htmlToWhatsApp(n.message);
  const link = safeLink(n.link, traderUrl);
  const body = [`🔔 *${title}*`, message, link].filter((x) => x && x.length).join('\n');
  return capMessage(body);
}
