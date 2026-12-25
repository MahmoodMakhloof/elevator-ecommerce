import * as sanitizeHtml from 'sanitize-html';

/**
 * Build a URL-safe slug from arbitrary text. ASCII-only output (Next.js does not
 * reliably serve non-ASCII route folders at runtime — see the guides feature),
 * so non-latin titles fall back to "post" and uniqueness is enforced elsewhere.
 */
export function slugify(input: string): string {
  const base = (input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'post';
}

/**
 * Sanitize admin-authored WYSIWYG HTML before it is stored. This is the primary
 * XSS defense; the client renders the stored HTML directly.
 */
export function sanitizeBlogHtml(html: string): string {
  if (!html) return '';
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'h2',
      'h3',
      'h4',
      'strong',
      'em',
      'u',
      's',
      'ul',
      'ol',
      'li',
      'a',
      'img',
      'blockquote',
      'code',
      'pre',
      'br',
      'hr',
      'figure',
      'figcaption',
      // Tables — used by price-guide / comparison articles (a real ranking
      // factor for "أسعار قطع غيار المصاعد" style queries).
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'caption',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      // width/height keep the page from jumping while a picture loads.
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      th: ['scope'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    transformTags: {
      a: (tagName, attribs) => ({
        tagName: 'a',
        attribs: { ...attribs, rel: 'noopener noreferrer' },
      }),
    },
  });
}
