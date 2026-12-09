import { buildJwtAssertion, GSC_TOKEN_URL, mapApiRows, parseServiceAccount, parseSiteUrl, type GscRow, type ServiceAccount } from './search-console';

export interface GscConfig { account: ServiceAccount; siteUrl: string }

/** The two env values together; null (feature off) when either is missing or malformed. Never throws, never logs the key. */
export function readGscConfig(env: NodeJS.ProcessEnv = process.env): GscConfig | null {
  const account = parseServiceAccount(env.GSC_SERVICE_ACCOUNT_JSON);
  const siteUrl = parseSiteUrl(env.GSC_SITE_URL);
  return account && siteUrl ? { account, siteUrl } : null;
}

/** Rows per request: the API caps at 25 000; the top rows by clicks are what the reports need. */
export const GSC_ROWS_PER_DAY = 5000;

export class SearchConsoleError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** Minimal Search Console client (service-account JWT + searchAnalytics.query) over fetch, so it can be faked in tests. */
export class SearchConsoleClient {
  private token: { value: string; exp: number } | null = null;

  constructor(private readonly cfg: GscConfig, private readonly fetchImpl: typeof fetch = fetch, private readonly clock: () => Date = () => new Date()) {}

  private async accessToken(): Promise<string> {
    const now = this.clock();
    if (this.token && this.token.exp > now.getTime() + 60_000) return this.token.value;
    const res = await this.fetchImpl(this.cfg.account.token_uri || GSC_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: buildJwtAssertion(this.cfg.account, now) }).toString(),
    });
    if (!res.ok) throw new SearchConsoleError(`Google sign-in refused (HTTP ${res.status})`, res.status);
    const j: any = await res.json();
    if (typeof j?.access_token !== 'string') throw new SearchConsoleError('Google sign-in returned no token');
    this.token = { value: j.access_token, exp: now.getTime() + (Number(j.expires_in) || 3600) * 1000 };
    return this.token.value;
  }

  /** One UTC day of (page, query) rows. */
  async fetchDay(day: string): Promise<GscRow[]> {
    const token = await this.accessToken();
    const res = await this.fetchImpl(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(this.cfg.siteUrl)}/searchAnalytics/query`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ startDate: day, endDate: day, dimensions: ['date', 'page', 'query'], rowLimit: GSC_ROWS_PER_DAY, dataState: 'final' }),
    });
    if (!res.ok) {
      // 403 = the service account was not added to the property; keep the message free of anything secret.
      throw new SearchConsoleError(res.status === 403 ? 'Search Console refused access: add the service account as a user of the property' : `Search Console request failed (HTTP ${res.status})`, res.status);
    }
    const j: any = await res.json();
    return mapApiRows(j?.rows);
  }
}
