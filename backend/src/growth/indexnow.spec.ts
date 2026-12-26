import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INDEXNOW_KEY, changedSince, indexNowMessage, readSitemap } from './indexnow';
import { IndexNowService } from './indexnow.service';

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<url><loc>https://montralift.com/items/a&amp;b</loc><image:image><image:loc>https://montralift.com/p.webp</image:loc></image:image><lastmod>2026-12-26T10:00:00.000Z</lastmod></url>
<url><loc>https://montralift.com/old</loc><lastmod>2026-11-01T10:00:00.000Z</lastmod></url>
<url><loc>https://montralift.com/undated</loc></url>
<url><loc>https://elsewhere.com/x</loc><lastmod>2026-12-26T10:00:00.000Z</lastmod></url>
</urlset>`;
const since = new Date('2026-12-25T10:00:00Z');

describe('IndexNow', () => {
  it('reads the pages of the sitemap, not its pictures', () => {
    expect(readSitemap(xml).map((e) => [e.url, e.changed?.toISOString().slice(0, 10) ?? null])).toEqual([
      ['https://montralift.com/items/a&b', '2026-12-26'],
      ['https://montralift.com/old', '2026-11-01'],
      ['https://montralift.com/undated', null],
      ['https://elsewhere.com/x', '2026-12-26'],
    ]);
  });

  it('sends what changed lately on our own site only', () => {
    expect(changedSince(readSitemap(xml), since, 'montralift.com')).toEqual(['https://montralift.com/items/a&b']);
  });

  it('stands on the site as the file the engines ask for', () => {
    const file = join(__dirname, '../../../frontend-client/public', `${INDEXNOW_KEY}.txt`);
    // The backend image is built without the site beside it; in the repository both must agree.
    if (existsSync(join(__dirname, '../../../frontend-client'))) expect(readFileSync(file, 'utf8').trim()).toBe(INDEXNOW_KEY);
    expect(indexNowMessage('https://montralift.com', []).keyLocation).toBe(`https://montralift.com/${INDEXNOW_KEY}.txt`);
  });

  describe('the daily run', () => {
    const lock = { withLock: jest.fn((_n: string, _ms: number, run: () => unknown) => run()) };
    const service = new IndexNowService(lock as any);
    (service as any).wait = jest.fn(async () => undefined);
    const answer = (cache = 'HIT', body = xml) => ({ ok: true, status: 200, headers: new Headers({ 'x-nextjs-cache': cache }), text: async () => body }) as any;
    const real = global.fetch;
    const env = process.env.NODE_ENV;
    afterEach(() => {
      global.fetch = real;
      process.env.NODE_ENV = env;
    });

    it('sends the changed pages once', async () => {
      const calls: [string, RequestInit | undefined][] = [];
      global.fetch = jest.fn(async (url: any, init?: any) => {
        calls.push([String(url), init]);
        return answer();
      }) as any;
      expect(await service.send(new Date('2026-12-26T12:00:00Z'))).toBe(1);
      expect(calls.map((c) => c[0])).toEqual(['https://montralift.com/sitemap.xml', 'https://api.indexnow.org/indexnow']);
      expect(JSON.parse(String(calls[1][1]!.body)).urlList).toEqual(['https://montralift.com/items/a&b']);
    });

    it('asks nobody when nothing changed, and never throws', async () => {
      const ask = jest.fn(async () => answer());
      global.fetch = ask as any;
      expect(await service.send(new Date('2027-02-01T00:00:00Z'))).toBe(0);
      expect(ask).toHaveBeenCalledTimes(1);
      global.fetch = jest.fn(async () => { throw new Error('away'); }) as any;
      expect(await service.send()).toBe(0);
    });

    it('waits for the fresh sitemap when the site answers with its old copy', async () => {
      const old = xml.replaceAll('2026-12-26', '2026-10-01');
      const asked = [answer('STALE', old), answer('HIT'), answer()];
      const calls: string[] = [];
      global.fetch = jest.fn(async (url: any) => (calls.push(String(url)), asked.shift())) as any;
      expect(await service.send(new Date('2026-12-26T12:00:00Z'))).toBe(1);
      expect(calls.filter((u) => u.endsWith('/sitemap.xml'))).toHaveLength(2);
      // A site that keeps answering old is not asked for ever.
      global.fetch = jest.fn(async () => answer('STALE', old)) as any;
      expect(await service.send(new Date('2026-12-26T12:00:00Z'))).toBe(0);
      expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    it('is off away from the live site', async () => {
      global.fetch = jest.fn() as any;
      process.env.NODE_ENV = 'test';
      expect(await service.daily()).toBeNull();
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });
});
