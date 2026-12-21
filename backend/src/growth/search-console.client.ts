import { GoogleAuthError, GoogleTokenSource, readGoogleOAuth, type GoogleAuth, type GoogleOAuth } from './google-auth';
import { GSC_SCOPE, mapApiRows, parseServiceAccount, parseSiteUrl, type GscRow, type ServiceAccount } from './search-console';

/** The property and one sign-in: the owner's OAuth refresh token when set, else the service account key (google-auth.ts). */
export interface GscConfig { account?: ServiceAccount; oauth?: GoogleOAuth; siteUrl: string }

/** Null (feature off) when the site URL or every sign-in is missing or malformed. Never throws, never logs the key. */
export function readGscConfig(env: NodeJS.ProcessEnv = process.env): GscConfig | null {
  const siteUrl = parseSiteUrl(env.GSC_SITE_URL);
  if (!siteUrl) return null;
  const oauth = readGoogleOAuth(env);
  if (oauth) return { oauth, siteUrl };
  const account = parseServiceAccount(env.GSC_SERVICE_ACCOUNT_JSON);
  return account ? { account, siteUrl } : null;
}

export function gscAuth(cfg: GscConfig): GoogleAuth {
  return cfg.account ? { kind: 'service-account', account: cfg.account } : { kind: 'oauth', oauth: cfg.oauth! };
}

/** Rows per request: the API caps at 25 000; the top rows by clicks are what the reports need. */
export const GSC_ROWS_PER_DAY = 5000;

export class SearchConsoleError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** Minimal Search Console client (Google sign-in + searchAnalytics.query) over fetch, so it can be faked in tests. */
export class SearchConsoleClient {
  private readonly tokens: GoogleTokenSource;

  constructor(private readonly cfg: GscConfig, private readonly fetchImpl: typeof fetch = fetch, clock: () => Date = () => new Date()) {
    this.tokens = new GoogleTokenSource(gscAuth(cfg), GSC_SCOPE, fetchImpl, clock);
  }

  private async accessToken(): Promise<string> {
    try {
      return await this.tokens.accessToken();
    } catch (e) {
      if (e instanceof GoogleAuthError) throw new SearchConsoleError(e.message, e.status);
      throw e;
    }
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
      // 403 = the signed-in account has no access to the property; keep the message free of anything secret.
      throw new SearchConsoleError(
        res.status === 403
          ? this.cfg.account
            ? 'Search Console refused access: add the service account as a user of the property'
            : 'Search Console refused access: the Google account behind the refresh token is not a user of the property'
          : `Search Console request failed (HTTP ${res.status})`,
        res.status,
      );
    }
    const j: any = await res.json();
    return mapApiRows(j?.rows);
  }
}
