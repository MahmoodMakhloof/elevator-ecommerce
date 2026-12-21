/**
 * Google Search Console (concierge item 6). Pure helpers, no Nest/Prisma/network:
 * the service reads/writes rows, the client talks to Google, these turn raw numbers into the two admin reports.
 *
 * Conventions (docs/SEO_SEARCH_CONSOLE.md):
 *  - A «page» is the URL path only (decoded, no query/hash, no trailing slash except «/»), so a Search Console URL and an
 *    attribution `landingPath` of the same page compare equal.
 *  - Position is weighted by impressions when rows are merged. CTR = clicks / impressions.
 *  - Search Console keeps anonymised queries out of query rows; the totals here are of what Google returns.
 */
import { createSign } from 'crypto';

export const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
export const GSC_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const PAGE_MAX = 300;
export const QUERY_MAX = 200;

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

/** The service-account key from env: the JSON file base64-encoded (recommended) or pasted as one line. Null when missing/invalid. */
export function parseServiceAccount(raw: string | undefined | null): ServiceAccount | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  const candidates: string[] = [text];
  try {
    candidates.push(Buffer.from(text, 'base64').toString('utf8'));
  } catch {
    /* not base64 */
  }
  for (const c of candidates) {
    try {
      const j = JSON.parse(c);
      if (j && typeof j.client_email === 'string' && typeof j.private_key === 'string' && j.private_key.includes('PRIVATE KEY')) {
        return { client_email: j.client_email, private_key: j.private_key, token_uri: typeof j.token_uri === 'string' ? j.token_uri : undefined };
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

/** Search Console property: «sc-domain:example.com» or a URL prefix «https://example.com/». */
export function parseSiteUrl(raw: string | undefined | null): string | null {
  const v = (raw ?? '').trim();
  if (/^sc-domain:[a-z0-9.-]+$/i.test(v)) return v;
  if (/^https?:\/\/[^\s/]+\/?.*$/i.test(v)) return v.endsWith('/') ? v : `${v}/`;
  return null;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Signed JWT («assertion») Google exchanges for an access token (RS256, valid one hour). */
export function buildJwtAssertion(sa: ServiceAccount, now: Date, scope: string = GSC_SCOPE): string {
  const iat = Math.floor(now.getTime() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope, aud: sa.token_uri || GSC_TOKEN_URL, iat, exp: iat + 3600 }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claims}`);
  return `${head}.${claims}.${b64url(signer.sign(sa.private_key))}`;
}

/** URL or path → comparable path: decoded, no origin/query/hash, no trailing slash (except «/»). Null if unusable. */
export function normalizePath(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let v = input.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) {
    try {
      v = new URL(v).pathname;
    } catch {
      return null;
    }
  }
  v = v.split('#')[0].split('?')[0];
  try {
    v = decodeURIComponent(v);
  } catch {
    /* keep as is */
  }
  if (!v.startsWith('/')) v = `/${v}`;
  if (v.length > 1) v = v.replace(/\/+$/, '') || '/';
  return v.length <= PAGE_MAX ? v : null;
}

export interface GscRow {
  date: string; // YYYY-MM-DD
  page: string; // normalised path
  query: string;
  clicks: number;
  impressions: number;
  /** Average position in that row (1 = top). */
  position: number;
  ctr: number;
}

/** Search Analytics API rows (dimensions date, page, query) → stored rows; rows we cannot key are dropped. */
export function mapApiRows(apiRows: unknown): GscRow[] {
  if (!Array.isArray(apiRows)) return [];
  // Several API rows can map to ONE stored row: a domain property (sc-domain:) reports http/https/www
  // variants of a URL separately, and the path drops the host and the query string. Stored one by one,
  // the later row would overwrite the earlier (unique date+page+query). They are added up instead,
  // with the position averaged by impressions (how Search Console itself averages it).
  const merged = new Map<string, GscRow & { posWeight: number }>();
  for (const r of apiRows) {
    const keys = Array.isArray(r?.keys) ? r.keys : [];
    const [date, pageUrl, query] = keys as string[];
    const page = normalizePath(pageUrl);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !page || typeof query !== 'string' || !query.trim()) continue;
    const impressions = Math.max(0, Math.round(Number(r.impressions) || 0));
    const clicks = Math.max(0, Math.round(Number(r.clicks) || 0));
    const position = Math.max(0, Number(r.position) || 0);
    const q = query.trim().slice(0, QUERY_MAX);
    const key = `${date}\u0000${page}\u0000${q}`;
    const weight = Math.max(1, impressions);
    const cur = merged.get(key);
    if (!cur) {
      merged.set(key, { date, page, query: q, clicks, impressions, position, ctr: 0, posWeight: weight });
      continue;
    }
    cur.position = (cur.position * cur.posWeight + position * weight) / (cur.posWeight + weight);
    cur.posWeight += weight;
    cur.clicks += clicks;
    cur.impressions += impressions;
  }
  return [...merged.values()].map(({ posWeight: _w, ...row }) => ({
    ...row,
    ctr: row.impressions ? Math.min(1, row.clicks / row.impressions) : 0,
  }));
}

// ── Report: pages that bring customers ──────────────────────────────────────

export interface PageStat { page: string; clicks: number; impressions: number; position: number | null }
export interface PageConversion { page: string; requests: number; signups: number; deals: number }

export interface PageReportRow {
  page: string;
  clicks: number;
  impressions: number;
  ctrPct: number | null;
  position: number | null;
  requests: number;
  signups: number;
  deals: number;
  /** requests / clicks, as a percentage. */
  requestsPerClickPct: number | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);

/**
 * Search Console page stats + the customers attributed to the same landing page (channel SEO).
 * Attribution paths are normalised and merged first (`/x?a=1` and `/x/` are one page).
 */
export function mergePageReport(stats: PageStat[], conversions: PageConversion[], limit = 100): PageReportRow[] {
  const map = new Map<string, PageReportRow>();
  const row = (page: string): PageReportRow =>
    map.get(page) ?? (map.set(page, { page, clicks: 0, impressions: 0, ctrPct: null, position: null, requests: 0, signups: 0, deals: 0, requestsPerClickPct: null }).get(page)!);
  const posWeight = new Map<string, number>();
  for (const s of stats) {
    const p = normalizePath(s.page);
    if (!p) continue;
    const r = row(p);
    r.clicks += s.clicks;
    r.impressions += s.impressions;
    if (s.position !== null) {
      r.position = (r.position ?? 0) + s.position * s.impressions;
      posWeight.set(p, (posWeight.get(p) ?? 0) + s.impressions);
    }
  }
  for (const c of conversions) {
    const p = normalizePath(c.page);
    if (!p) continue;
    const r = row(p);
    r.requests += c.requests;
    r.signups += c.signups;
    r.deals += c.deals;
  }
  const rows = [...map.values()].map((r) => {
    const w = posWeight.get(r.page) ?? 0;
    return { ...r, position: r.position !== null && w ? r1(r.position / w) : null, ctrPct: pct(r.clicks, r.impressions), requestsPerClickPct: pct(r.requests, r.clicks) };
  });
  return rows
    .filter((r) => r.requests > 0 || r.signups > 0 || r.clicks > 0)
    .sort((a, b) => b.deals - a.deals || b.requests - a.requests || b.signups - a.signups || b.clicks - a.clicks)
    .slice(0, limit);
}

// ── Report: queries we show up for without a good page ─────────────────────

export interface QueryPageStat { query: string; page: string; clicks: number; impressions: number; position: number }

export type GapReason = 'HOME_ONLY' | 'POOR_POSITION' | 'LOW_CTR';

export interface QueryGap {
  query: string;
  impressions: number;
  clicks: number;
  ctrPct: number | null;
  /** Average position over all pages for the query. */
  position: number | null;
  /** The page that gets most impressions for it. */
  bestPage: string;
  bestPagePosition: number | null;
  reasons: GapReason[];
}

export interface GapOptions {
  minImpressions: number;
  /** Worse (higher) than this = «not on the first page». */
  poorPosition: number;
  /** Below this CTR (percent) while on the first page = a weak title/snippet. */
  lowCtrPct: number;
  limit?: number;
}

/**
 * Queries with real visibility whose best page is not good enough:
 *  - HOME_ONLY: only the home page shows up for it (no dedicated page);
 *  - POOR_POSITION: the best page ranks worse than `poorPosition`;
 *  - LOW_CTR: it ranks on the first page but few click (CTR under `lowCtrPct`).
 */
export function findQueryGaps(rows: QueryPageStat[], o: GapOptions): QueryGap[] {
  const byQuery = new Map<string, QueryPageStat[]>();
  for (const r of rows) (byQuery.get(r.query) ?? byQuery.set(r.query, []).get(r.query)!).push(r);
  const out: QueryGap[] = [];
  for (const [query, pages] of byQuery) {
    const impressions = pages.reduce((n, p) => n + p.impressions, 0);
    if (impressions < o.minImpressions) continue;
    const clicks = pages.reduce((n, p) => n + p.clicks, 0);
    const best = [...pages].sort((a, b) => b.impressions - a.impressions || a.position - b.position)[0];
    const weighted = pages.reduce((n, p) => n + p.position * p.impressions, 0) / impressions;
    const ctrPct = pct(clicks, impressions);
    const reasons: GapReason[] = [];
    if (pages.every((p) => p.page === '/')) reasons.push('HOME_ONLY');
    if (best.position > o.poorPosition) reasons.push('POOR_POSITION');
    else if (ctrPct !== null && ctrPct < o.lowCtrPct) reasons.push('LOW_CTR');
    if (!reasons.length) continue;
    out.push({ query, impressions, clicks, ctrPct, position: r1(weighted), bestPage: best.page, bestPagePosition: r1(best.position), reasons });
  }
  return out.sort((a, b) => b.impressions - a.impressions).slice(0, o.limit ?? 100);
}

/** Days (YYYY-MM-DD) to pull: the `days` ending `lagDays` before today (Search Console data lags a day or two). */
export function syncDays(now: Date, days: number, lagDays = 2): string[] {
  const out: string[] = [];
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - lagDays * 86_400_000;
  for (let i = Math.max(1, days) - 1; i >= 0; i--) out.push(new Date(end - i * 86_400_000).toISOString().slice(0, 10));
  return out;
}
