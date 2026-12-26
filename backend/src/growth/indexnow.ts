/**
 * IndexNow: telling Bing (and with it Copilot and ChatGPT search), Yandex and others which pages changed, instead of
 * waiting for them to come and look. Google does not take part; it reads the sitemap. No account and no secret: the key
 * only proves the site is ours by standing on it as a file, frontend-client/public/<key>.txt. docs/SEO_SEARCH_CONSOLE.md.
 */
export const INDEXNOW_KEY = '373395bb6bc4d8ae46b25337f855aae6';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
/** Most addresses one message may carry. */
export const INDEXNOW_MAX = 10_000;

export interface SitemapEntry {
  url: string;
  changed: Date | null;
}

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** The pages of our own sitemap.xml. Only <loc> and <lastmod> of each <url>: the pictures have a <loc> of their own kind. */
export function readSitemap(xml: string): SitemapEntry[] {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, body]) => {
    const url = /<loc>([^<]+)<\/loc>/.exec(body)?.[1];
    if (!url) return [];
    const at = Date.parse(/<lastmod>([^<]+)<\/lastmod>/.exec(body)?.[1] ?? '');
    return [{ url: unescape(url.trim()), changed: Number.isNaN(at) ? null : new Date(at) }];
  });
}

/** Pages of this host changed after a moment. One that does not say when it changed is left out: it is not news. */
export function changedSince(entries: SitemapEntry[], since: Date, host: string): string[] {
  return [...new Set(entries.filter((e) => e.changed && e.changed > since && hostOf(e.url) === host).map((e) => e.url))].slice(0, INDEXNOW_MAX);
}

export function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export const indexNowMessage = (site: string, urlList: string[]) => ({ host: hostOf(site), key: INDEXNOW_KEY, keyLocation: `${site}/${INDEXNOW_KEY}.txt`, urlList });
