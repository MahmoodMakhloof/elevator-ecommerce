import { existsSync } from 'fs';
import { join } from 'path';
import { sanitizeBlogHtml } from '../../blogs/blog-content.util';
import { ARTICLES } from './articles';
import { contentHash } from './hash';
import { SEEDED_CONTENT_HASHES } from './seeded-hashes';
import { CATEGORY_SLUGS, GUIDE_SLUGS, PRICE_SCENARIO_SLUGS, STATIC_PATHS } from './site-paths';

/**
 * Quality gate for the SEO articles. These rules exist because each one was
 * broken by an earlier version of this content:
 *  - hand-typed EGP figures went stale and contradicted the live catalogue;
 *  - links to pages that don't exist become soft-404s in Search Console;
 *  - thin pages don't rank for head terms however good the metadata is.
 */

const PUBLIC_DIR = join(__dirname, '../../../../frontend-client/public');
const hasFrontend = existsSync(PUBLIC_DIR);

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const words = (html: string) => text(html).split(' ').filter(Boolean).length;

const BLOG_SLUGS = ARTICLES.map((a) => a.slug);

function isKnownInternal(href: string): boolean {
  const [pathPart, query] = href.split('?');
  const path = decodeURIComponent(pathPart);
  if (query !== undefined) {
    // Catalogue search is the only query-string link allowed.
    return path === '/items' && /^search=[^&]+$/.test(query);
  }
  if (STATIC_PATHS.includes(path)) return true;
  const [, section, slug, extra] = path.split('/');
  if (extra !== undefined || !slug) return false;
  if (section === 'categories') return CATEGORY_SLUGS.includes(slug);
  if (section === 'guides') return GUIDE_SLUGS.includes(slug);
  if (section === 'blog') return BLOG_SLUGS.includes(slug);
  if (section === 'elevator-price') return PRICE_SCENARIO_SLUGS.includes(slug);
  return false;
}

describe('SEO blog articles', () => {
  it('has the planned 30 articles with unique slugs, titles and primary keywords', () => {
    expect(ARTICLES).toHaveLength(30);
    for (const key of ['slug', 'titleAr', 'metaTitleAr', 'coverImage'] as const) {
      expect(new Set(ARTICLES.map((a) => a[key])).size).toBe(ARTICLES.length);
    }
    expect(new Set(ARTICLES.map((a) => a.keywords[0])).size).toBe(ARTICLES.length);
    expect(ARTICLES.filter((a) => a.featured)).toHaveLength(1);
  });

  describe.each(ARTICLES.map((a) => [a.slug, a] as const))('%s', (_slug, a) => {
    it('has search-length metadata', () => {
      expect(a.keywords.length).toBeGreaterThanOrEqual(3);
      expect(a.metaTitleAr.length).toBeLessThanOrEqual(65);
      expect(a.metaDescriptionAr.length).toBeGreaterThanOrEqual(110);
      expect(a.metaDescriptionAr.length).toBeLessThanOrEqual(165);
      expect(a.excerptAr.length).toBeLessThanOrEqual(260);
    });

    it('is substantive: ≥1,000 words, ≥4 H2 sections, an FAQ and related reading', () => {
      expect(words(a.contentAr)).toBeGreaterThanOrEqual(1000);
      expect((a.contentAr.match(/<h2>/g) ?? []).length).toBeGreaterThanOrEqual(4);
      expect(a.contentAr).toContain('<h2>أسئلة شائعة</h2>');
      expect(a.contentAr).toContain('<h2>اقرأ أيضًا</h2>');
      expect(a.contentAr).not.toMatch(/<h1/);
    });

    it('mentions its primary keyword in the title and the opening paragraph', () => {
      const primary = a.keywords[0];
      const norm = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
      expect(norm(a.titleAr + ' ' + a.metaTitleAr)).toContain(norm(primary));
      const opening = text(a.contentAr.slice(0, a.contentAr.indexOf('<h2>')));
      expect(norm(opening)).toContain(norm(primary));
    });

    it('contains no hand-typed prices (live prices come from the catalogue)', () => {
      const body = text(a.contentAr) + ' ' + a.excerptAr + ' ' + a.metaDescriptionAr;
      expect(body).not.toMatch(
        /[0-9٠-٩][0-9٠-٩,.،\s]*(ألف|مليون)?\s*(جنيه|ج\.م|EGP|دولار|\$)/,
      );
    });

    it('links only to pages that exist', () => {
      const hrefs = [...a.contentAr.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
      expect(hrefs.length).toBeGreaterThanOrEqual(6);
      const bad = hrefs.filter((h) => !isKnownInternal(h));
      expect(bad).toEqual([]);
      // Never links to itself.
      expect(hrefs.map((h) => decodeURIComponent(h))).not.toContain(`/blog/${a.slug}`);
    });

    it('has a cover and at least one captioned in-article figure with alt text', () => {
      expect(a.coverImage).toMatch(/^\/images\/blog\/[a-z0-9-]+\.webp$/);
      const imgs = [...a.contentAr.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)];
      expect(imgs.length).toBeGreaterThanOrEqual(1);
      for (const [, src, alt] of imgs) {
        expect(src).toMatch(/^\/images\/blog\/[a-z0-9-]+\.webp$/);
        expect(alt.length).toBeGreaterThan(10);
      }
      expect((a.contentAr.match(/<figcaption>/g) ?? []).length).toBe(imgs.length);
      if (hasFrontend) {
        for (const src of [a.coverImage, ...imgs.map((m) => m[1])]) {
          expect(existsSync(join(PUBLIC_DIR, src))).toBe(true);
        }
      }
    });

    it('survives the admin sanitizer unchanged (so re-saving in the editor is lossless)', () => {
      const strip = (s: string) => s.replace(/ rel="noopener noreferrer"/g, '');
      expect(strip(sanitizeBlogHtml(a.contentAr))).toBe(a.contentAr);
    });

    it('has its content hash registered so future revisions can upgrade prod', () => {
      const hash = contentHash(a.contentAr);
      if (!SEEDED_CONTENT_HASHES.has(hash)) {
        throw new Error(`add '${hash}' to seeded-hashes.ts (${a.slug})`);
      }
    });
  });
});
