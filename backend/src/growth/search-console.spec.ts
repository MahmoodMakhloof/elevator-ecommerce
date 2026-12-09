import { createVerify, generateKeyPairSync } from 'crypto';
import { SearchConsoleClient, readGscConfig, SearchConsoleError } from './search-console.client';
import {
  buildJwtAssertion, findQueryGaps, mapApiRows, mergePageReport, normalizePath, parseServiceAccount, parseSiteUrl, syncDays,
} from './search-console';
import { SearchConsoleService } from './search-console.service';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const account = { client_email: 'bot@proj.iam.gserviceaccount.com', private_key: pem };
const accountJson = JSON.stringify(account);

describe('service account + site url parsing', () => {
  it('accepts raw one-line JSON or base64 of it, rejects junk', () => {
    expect(parseServiceAccount(accountJson)?.client_email).toBe(account.client_email);
    expect(parseServiceAccount(Buffer.from(accountJson).toString('base64'))?.client_email).toBe(account.client_email);
    expect(parseServiceAccount('')).toBeNull();
    expect(parseServiceAccount('not json')).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ client_email: 'x', private_key: 'nope' }))).toBeNull();
  });
  it('accepts a domain property or a URL prefix', () => {
    expect(parseSiteUrl('sc-domain:montralift.com')).toBe('sc-domain:montralift.com');
    expect(parseSiteUrl('https://montralift.com')).toBe('https://montralift.com/');
    expect(parseSiteUrl('montralift.com')).toBeNull();
    expect(parseSiteUrl(undefined)).toBeNull();
  });
  it('readGscConfig is null unless both are valid', () => {
    expect(readGscConfig({ GSC_SERVICE_ACCOUNT_JSON: accountJson } as any)).toBeNull();
    expect(readGscConfig({ GSC_SITE_URL: 'sc-domain:a.com' } as any)).toBeNull();
    expect(readGscConfig({ GSC_SERVICE_ACCOUNT_JSON: accountJson, GSC_SITE_URL: 'sc-domain:a.com' } as any)?.siteUrl).toBe('sc-domain:a.com');
  });
});

describe('JWT assertion', () => {
  it('is RS256-signed with the right claims', () => {
    const jwt = buildJwtAssertion(account, new Date('2026-12-09T00:00:00Z'));
    const [h, c, sig] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
    expect(claims.iss).toBe(account.client_email);
    expect(claims.scope).toContain('webmasters.readonly');
    expect(claims.exp - claims.iat).toBe(3600);
    const v = createVerify('RSA-SHA256');
    v.update(`${h}.${c}`);
    expect(v.verify(publicKey, Buffer.from(sig, 'base64url'))).toBe(true);
  });
});

describe('normalizePath / mapApiRows', () => {
  it('makes URLs and landing paths comparable', () => {
    expect(normalizePath('https://montralift.com/categories/x/?utm=1#a')).toBe('/categories/x');
    expect(normalizePath('/categories/x')).toBe('/categories/x');
    expect(normalizePath('https://montralift.com')).toBe('/');
    expect(normalizePath('https://montralift.com/%D9%85%D8%A7%D9%83%D9%8A%D9%86%D8%A9')).toBe('/ماكينة');
    expect(normalizePath(5 as any)).toBeNull();
    expect(normalizePath('/' + 'a'.repeat(400))).toBeNull();
  });
  it('adds up rows that land on the same page + query (www / http variants of a domain property)', () => {
    const rows = mapApiRows([
      { keys: ['2026-12-07', 'https://montralift.com/a', 'q'], clicks: 2, impressions: 100, position: 4 },
      { keys: ['2026-12-07', 'https://www.montralift.com/a/', 'q'], clicks: 1, impressions: 300, position: 8 },
      { keys: ['2026-12-07', 'https://montralift.com/a', 'other'], clicks: 0, impressions: 10, position: 20 },
    ]);
    expect(rows).toHaveLength(2);
    const a = rows.find((r) => r.query === 'q')!;
    expect(a).toMatchObject({ page: '/a', clicks: 3, impressions: 400 });
    expect(a.position).toBeCloseTo(7, 5);
    expect(a.ctr).toBeCloseTo(3 / 400, 6);
    expect(Object.keys(a)).not.toContain('posWeight');
  });

  it('maps API rows and drops the ones it cannot key', () => {
    const rows = mapApiRows([
      { keys: ['2026-12-07', 'https://montralift.com/a/', ' ماكينة مصعد '], clicks: 3, impressions: 60, position: 4.2 },
      { keys: ['bad', 'https://montralift.com/a', 'q'], clicks: 1, impressions: 1, position: 1 },
      { keys: ['2026-12-07', 'https://montralift.com/a', ''], clicks: 1, impressions: 1, position: 1 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: '2026-12-07', page: '/a', query: 'ماكينة مصعد', clicks: 3, impressions: 60 });
    expect(rows[0].ctr).toBeCloseTo(0.05, 5);
    expect(mapApiRows(null)).toEqual([]);
  });
});

describe('mergePageReport', () => {
  it('merges Search Console stats with attributed customers on the normalised page', () => {
    const rows = mergePageReport(
      [{ page: '/lifts/motor', clicks: 40, impressions: 1000, position: 6 }, { page: '/blog', clicks: 5, impressions: 100, position: 12 }],
      [{ page: '/lifts/motor/?utm_source=google', requests: 4, signups: 0, deals: 1 }, { page: '/lifts/motor', requests: 0, signups: 2, deals: 0 }, { page: '/only-attr', requests: 1, signups: 0, deals: 0 }],
    );
    const top = rows[0];
    expect(top.page).toBe('/lifts/motor');
    expect([top.requests, top.signups, top.deals]).toEqual([4, 2, 1]);
    expect(top.ctrPct).toBe(4);
    expect(top.requestsPerClickPct).toBe(10);
    expect(rows.map((r) => r.page)).toEqual(['/lifts/motor', '/only-attr', '/blog']);
  });
});

describe('findQueryGaps', () => {
  const o = { minImpressions: 50, poorPosition: 10, lowCtrPct: 2 };
  it('flags poor position, home-only and weak CTR, skips healthy and tiny ones', () => {
    const gaps = findQueryGaps(
      [
        { query: 'مكنة مصعد', page: '/', clicks: 0, impressions: 300, position: 14 },
        { query: 'كارتة اسانسير', page: '/blog/x', clicks: 1, impressions: 200, position: 18 },
        { query: 'سيور مصعد', page: '/cat/belts', clicks: 1, impressions: 500, position: 4 },
        { query: 'ريليه مصعد', page: '/cat/relay', clicks: 80, impressions: 400, position: 3 },
        { query: 'نادرة', page: '/x', clicks: 0, impressions: 10, position: 30 },
      ],
      o,
    );
    expect(gaps.map((g) => g.query)).toEqual(['سيور مصعد', 'مكنة مصعد', 'كارتة اسانسير']);
    expect(gaps.find((g) => g.query === 'مكنة مصعد')!.reasons).toEqual(['HOME_ONLY', 'POOR_POSITION']);
    expect(gaps.find((g) => g.query === 'سيور مصعد')!.reasons).toEqual(['LOW_CTR']);
    expect(gaps.find((g) => g.query === 'كارتة اسانسير')!.reasons).toEqual(['POOR_POSITION']);
  });
  it('uses the page with most impressions as the best page', () => {
    const [g] = findQueryGaps(
      [{ query: 'q', page: '/a', clicks: 0, impressions: 90, position: 15 }, { query: 'q', page: '/b', clicks: 0, impressions: 10, position: 2 }],
      o,
    );
    expect(g.bestPage).toBe('/a');
    expect(g.impressions).toBe(100);
  });
});

describe('syncDays', () => {
  it('ends two days before today, oldest first', () => {
    expect(syncDays(new Date('2026-12-09T05:00:00Z'), 3)).toEqual(['2026-12-05', '2026-12-06', '2026-12-07']);
  });
});

describe('SearchConsoleClient (faked Google)', () => {
  const cfg = { account, siteUrl: 'sc-domain:montralift.com' };
  const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as any;

  it('signs in once, then queries one day and maps the rows', async () => {
    const calls: Array<{ url: string; init: any }> = [];
    const fake: any = async (url: string, init: any) => {
      calls.push({ url, init });
      if (url.includes('oauth2')) return json({ access_token: 'tok', expires_in: 3600 });
      return json({ rows: [{ keys: ['2026-12-07', 'https://montralift.com/a', 'q'], clicks: 1, impressions: 10, position: 3 }] });
    };
    const c = new SearchConsoleClient(cfg, fake);
    expect(await c.fetchDay('2026-12-07')).toHaveLength(1);
    await c.fetchDay('2026-12-06');
    expect(calls.filter((x) => x.url.includes('oauth2'))).toHaveLength(1);
    const q = calls.find((x) => x.url.includes('searchAnalytics'))!;
    expect(q.url).toContain(encodeURIComponent('sc-domain:montralift.com'));
    expect(q.init.headers.authorization).toBe('Bearer tok');
    expect(JSON.parse(q.init.body)).toMatchObject({ startDate: '2026-12-07', endDate: '2026-12-07', dimensions: ['date', 'page', 'query'] });
  });

  it('reports a 403 without leaking anything secret', async () => {
    const fake: any = async (url: string) => (url.includes('oauth2') ? json({ access_token: 't' }) : json({}, 403));
    await expect(new SearchConsoleClient(cfg, fake).fetchDay('2026-12-07')).rejects.toThrow(/add the service account/);
    const err = await new SearchConsoleClient(cfg, fake).fetchDay('2026-12-07').catch((e) => e);
    expect(err).toBeInstanceOf(SearchConsoleError);
    expect(String(err.message)).not.toContain('PRIVATE');
  });

  it('fails clearly when Google refuses the sign-in', async () => {
    const fake: any = async () => json({}, 401);
    await expect(new SearchConsoleClient(cfg, fake).fetchDay('2026-12-07')).rejects.toThrow(/sign-in refused/);
  });
});

describe('SearchConsoleService (faked db + Google)', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env = { ...saved };
  });

  function make(fetchDay: (d: string) => Promise<any[]>) {
    const prisma: any = {
      systemSetting: { findMany: async () => [] },
      searchConsoleSync: { upsert: jest.fn(async () => ({})) },
      $executeRaw: jest.fn(async () => 1),
    };
    const lock: any = { withLock: async (_n: string, _t: number, fn: () => any) => fn() };
    class Svc extends SearchConsoleService {
      protected makeClient() {
        return { fetchDay } as any;
      }
    }
    return { svc: new Svc(prisma, lock), prisma };
  }

  it('is a silent no-op without keys (no Google call, no db write)', async () => {
    delete process.env.GSC_SERVICE_ACCOUNT_JSON;
    delete process.env.GSC_SITE_URL;
    const fetchDay = jest.fn(async () => []);
    const { svc, prisma } = make(fetchDay);
    expect(await svc.disabledReason()).toBe('NOT_CONFIGURED');
    expect(await svc.dailyPull()).toBeNull();
    expect(await svc.sync(2)).toMatchObject({ ok: false, reason: 'NOT_CONFIGURED' });
    expect(fetchDay).not.toHaveBeenCalled();
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });

  it('is off while the admin switch is 0', async () => {
    process.env.GSC_SERVICE_ACCOUNT_JSON = accountJson;
    process.env.GSC_SITE_URL = 'sc-domain:a.com';
    const { svc, prisma } = make(async () => []);
    prisma.systemSetting.findMany = async () => [{ key: 'seo.gscEnabled', value: '0' }];
    expect(await svc.disabledReason()).toBe('SWITCHED_OFF');
  });

  it('pulls each day, stores rows and logs the day', async () => {
    process.env.GSC_SERVICE_ACCOUNT_JSON = accountJson;
    process.env.GSC_SITE_URL = 'sc-domain:a.com';
    const row = { date: '2026-12-07', page: '/a', query: 'q', clicks: 1, impressions: 5, position: 3, ctr: 0.2 };
    const { svc, prisma } = make(async () => [row]);
    const r = await svc.sync(2, new Date('2026-12-09T05:00:00Z'));
    expect(r.ok).toBe(true);
    expect(r.days).toEqual([{ day: '2026-12-06', rows: 1 }, { day: '2026-12-07', rows: 1 }]);
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
    expect(prisma.searchConsoleSync.upsert).toHaveBeenCalledTimes(2);
  });

  it('stops at the first failing day and logs the reason', async () => {
    process.env.GSC_SERVICE_ACCOUNT_JSON = accountJson;
    process.env.GSC_SITE_URL = 'sc-domain:a.com';
    const fetchDay = jest.fn(async () => {
      throw new Error('Search Console refused access: add the service account as a user of the property');
    });
    const { svc, prisma } = make(fetchDay as any);
    const r: any = await svc.sync(4, new Date('2026-12-09T05:00:00Z'));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('FAILED');
    expect(fetchDay).toHaveBeenCalledTimes(1);
    expect(prisma.searchConsoleSync.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.searchConsoleSync.upsert.mock.calls[0][0].create.status).toBe('FAILED');
  });
});
