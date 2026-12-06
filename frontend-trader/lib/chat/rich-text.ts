/**
 * Assistant replies → safe formatting blocks (bold, line breaks, bullet lists).
 *
 * The reply may carry the few tags the server keeps (b, strong, i, em, p, br,
 * ul, ol, li) or Markdown-ish text (**bold**, "- item", "1. item", "# title").
 * Everything becomes plain strings in a small tree that the UI renders as text
 * nodes — never as HTML — so nothing in a reply can inject markup or links.
 * Pure (copies: frontend-client/lib/chat/rich-text.ts — tested there —, frontend-trader/lib/chat/rich-text.ts, mobile core).
 */

export interface RichSpan {
  text: string;
  bold?: boolean;
}

export interface RichBlock {
  kind: 'p' | 'li';
  spans: RichSpan[];
}

const MAX_CHARS = 8000;

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ' };

function decode(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (m) => ENTITIES[m] ?? m);
}

/** Inline **bold**; an unmatched marker is dropped rather than shown. */
export function parseSpans(line: string): RichSpan[] {
  const out: RichSpan[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push({ text: line.slice(last, m.index) });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out
    .map((sp) => ({ ...sp, text: sp.text.replace(/\*\*/g, '') }))
    .filter((sp) => sp.text.length > 0)
    .map((sp) => (sp.bold ? sp : { text: sp.text }));
}

export function parseRichText(raw: unknown): RichBlock[] {
  let s = typeof raw === 'string' ? raw.slice(0, MAX_CHARS) : '';
  s = s
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\s*\/?\s*(p|ul|ol|div)\s*>/gi, '\n')
    .replace(/<\s*li\s*>/gi, '\n- ')
    .replace(/<\s*\/\s*li\s*>/gi, '\n')
    .replace(/<\s*\/?\s*(b|strong)\s*>/gi, '**')
    .replace(/<[^>]*>/g, '');
  s = decode(s);
  const blocks: RichBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) {
      const spans = parseSpans(para.join('\n'));
      if (spans.length) blocks.push({ kind: 'p', spans });
      para = [];
    }
  };
  for (const rawLine of s.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const item = /^(?:[-*•]|\d{1,3}[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const spans = parseSpans(item[1]);
      if (spans.length) blocks.push({ kind: 'li', spans });
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const text = heading[1].replace(/\*\*/g, '').trim();
      if (text) blocks.push({ kind: 'p', spans: [{ text, bold: true }] });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

/** Consecutive list items grouped, for renderers that need a list container. */
export function groupBlocks(blocks: RichBlock[]): Array<{ kind: 'p'; spans: RichSpan[] } | { kind: 'ul'; items: RichSpan[][] }> {
  const out: Array<{ kind: 'p'; spans: RichSpan[] } | { kind: 'ul'; items: RichSpan[][] }> = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (b.kind === 'li') {
      if (prev && prev.kind === 'ul') prev.items.push(b.spans);
      else out.push({ kind: 'ul', items: [b.spans] });
    } else out.push({ kind: 'p', spans: b.spans });
  }
  return out;
}
