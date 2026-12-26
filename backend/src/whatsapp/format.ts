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
  /** 0 or null = no supplier offer yet (most of the catalog). */
  price: number | null;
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

/** Price text for one part, or null when there is no real price to show. */
export function priceLabel(price: unknown): string | null {
  const n = typeof price === 'number' ? price : typeof price === 'string' && price.trim() ? Number(price) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م`;
}

const MD_IMAGE = /!\[[^\]\n]*\]\([^)\n]*\)/;
/** "0 ج.م" / "بسعر 0 جنيه" / "السعر: 0.00 ج.م". A lone zero is never a real Montra price. */
const ZERO_PRICE = /(?:(?:ب?(?:ال)?سعر[هاـ]*|بـ)\s*:?\s*)?(?<![\d,.])0(?:[.,]0+)?\s*(?:ج\.?\s?م|جنيه)(?![ء-ي])\.?/;

/**
 * gpt-4o-mini sometimes answers in Markdown even when told to use HTML. WhatsApp
 * shows Markdown literally, so convert what has a WhatsApp equivalent and drop
 * the rest. Runs AFTER htmlToWhatsApp, on the prose only (never on the parts list).
 */
export function markdownToWhatsApp(text: string): string {
  let s = String(text ?? '');
  // Code: keep the text, drop the backticks and fences.
  s = s.replace(/```[a-z]*(?=\n)\n?|```/gi, '').replace(/`([^`\n]+)`/g, '$1');
  // Images: WhatsApp cannot show them inline, and the parts list already links each product.
  s = s.replace(new RegExp(`^[ \\t]*(?:[-*+•][ \\t]+)?${MD_IMAGE.source}[ \\t]*(?:\\n|$)`, 'gm'), '');
  s = s.replace(new RegExp(MD_IMAGE.source, 'g'), '');
  // Zero prices: most of the catalog has no offer yet; "0 ج.م" reads as a real price.
  s = s.replace(new RegExp(`^[ \\t]*(?:[-*+•][ \\t]+)?${ZERO_PRICE.source}[ \\t]*(?:\\n|$)`, 'gm'), '');
  s = s.replace(new RegExp(ZERO_PRICE.source, 'g'), '').replace(/\(\s*\)/g, '');
  // Links: WhatsApp auto-links a bare URL, so keep "label: url" (label alone for non-http targets).
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]*)\)/g, (_m, label: string, url: string) => {
    const l = label.trim();
    if (!/^https?:\/\//i.test(url)) return l;
    return l === url ? url : `${l}: ${url}`;
  });
  // Headings → a bold line.
  s = s.replace(/^[ \t]*#{1,6}[ \t]+(.+?)[ \t#]*$/gm, '*$1*');
  // Horizontal rules → a blank line (before bullets, so "- - -" is not read as a bullet).
  s = s.replace(/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, '');
  // **bold** / __bold__ → WhatsApp *bold*.
  s = s.replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '*$1*').replace(/__(?=\S)([^_\n]*?\S)__/g, '*$1*');
  // "- x" / "* x" / "+ x" bullets → "• x".
  s = s.replace(/^[ \t]*[-*+][ \t]+/gm, '• ');
  s = s
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line !== '•')
    .join('\n');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

/** By id, which the site takes to the product's page: an Arabic address is hundreds of % signs in a chat. */
export function productLink(part: Pick<FormattablePart, 'itemId'>, clientUrl: string): string {
  return `${trimBase(clientUrl)}/items/${encodeURIComponent(part.itemId)}`;
}

/** Shown instead of a price for a part with no live offer (never "0 ج.م"). */
export const UNPRICED_LABEL = 'السعر عند الطلب';

/**
 * The AI reply plus up to 4 recommended parts, each with a storefront link.
 * An unpriced part says "السعر عند الطلب": a printed "0 ج.م" would read as a
 * real price.
 */
export function formatBotReply(replyHtml: string, parts: FormattablePart[], clientUrl: string): string {
  const text = markdownToWhatsApp(htmlToWhatsApp(replyHtml));
  const lines = (parts ?? []).slice(0, MAX_PARTS_IN_REPLY).map((p) => {
    const name = (p.nameAr && p.nameAr.trim()) || p.name;
    const price = priceLabel(p.price);
    return `• ${name} — ${price ?? UNPRICED_LABEL}\n  ${productLink(p, clientUrl)}`;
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

/**
 * Make sure a ready cart link the bot built reaches the customer verbatim,
 * whatever the model did with it. Appended last, never truncated.
 */
export function withCartLink(body: string, url: string | null | undefined): string {
  if (!url || body.includes(url)) return body;
  const tail = `🛒 سلتك جاهزة: ${url}`;
  const room = MAX_MESSAGE_CHARS - tail.length - 2;
  const head = body.length > room ? capMessage(body, Math.max(room, 1)) : body;
  return head.trim() ? `${head}\n\n${tail}` : tail;
}
