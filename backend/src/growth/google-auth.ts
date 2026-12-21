import { buildJwtAssertion, GSC_TOKEN_URL, parseServiceAccount, type ServiceAccount } from './search-console';

/**
 * How the backend signs in to Google's reporting APIs (Search Console, GA4 Data).
 *
 * Two ways, tried in this order:
 *  - the owner's own Google account (GOOGLE_OAUTH_CLIENT_ID / _SECRET / _REFRESH_TOKEN), when set: added
 *    2026-12-21 because Google's UI refuses newly created service accounts («email not found»,
 *    a known Google bug since April 2026). The refresh token is minted once, read-only scopes
 *    (webmasters.readonly + analytics.readonly). It wins when set, so a service account key that
 *    Google never let us add can stay in the env without breaking anything;
 *  - a service account key (GSC_SERVICE_ACCOUNT_JSON): the account must be added as a user of the
 *    Search Console property / GA4 property.
 * Never logs or returns a secret.
 */
export const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export interface GoogleOAuth { clientId: string; clientSecret: string; refreshToken: string }

export type GoogleAuth = { kind: 'service-account'; account: ServiceAccount } | { kind: 'oauth'; oauth: GoogleOAuth };

export function readGoogleOAuth(env: NodeJS.ProcessEnv = process.env): GoogleOAuth | null {
  const clientId = (env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim();
  const clientSecret = (env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim();
  const refreshToken = (env.GOOGLE_OAUTH_REFRESH_TOKEN ?? '').trim();
  return clientId && clientSecret && refreshToken ? { clientId, clientSecret, refreshToken } : null;
}

/** The owner's OAuth sign-in when set, else the service account; null when neither is. */
export function readGoogleAuth(env: NodeJS.ProcessEnv = process.env): GoogleAuth | null {
  const oauth = readGoogleOAuth(env);
  if (oauth) return { kind: 'oauth', oauth };
  const account = parseServiceAccount(env.GSC_SERVICE_ACCOUNT_JSON);
  return account ? { kind: 'service-account', account } : null;
}

export class GoogleAuthError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** Access tokens for one sign-in, cached until a minute before they expire. */
export class GoogleTokenSource {
  private token: { value: string; exp: number } | null = null;

  constructor(
    private readonly auth: GoogleAuth,
    private readonly scope: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async accessToken(): Promise<string> {
    const now = this.clock();
    if (this.token && this.token.exp > now.getTime() + 60_000) return this.token.value;
    const body =
      this.auth.kind === 'service-account'
        ? new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: buildJwtAssertion(this.auth.account, now, this.scope) })
        : new URLSearchParams({
            grant_type: 'refresh_token',
            client_id: this.auth.oauth.clientId,
            client_secret: this.auth.oauth.clientSecret,
            refresh_token: this.auth.oauth.refreshToken,
          });
    const url = this.auth.kind === 'service-account' ? this.auth.account.token_uri || GSC_TOKEN_URL : OAUTH_TOKEN_URL;
    const res = await this.fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    if (!res.ok) {
      throw new GoogleAuthError(
        this.auth.kind === 'oauth' && (res.status === 400 || res.status === 401)
          ? 'Google sign-in refused: the refresh token is wrong, revoked or expired; mint a new one'
          : `Google sign-in refused (HTTP ${res.status})`,
        res.status,
      );
    }
    const j: any = await res.json();
    if (typeof j?.access_token !== 'string') throw new GoogleAuthError('Google sign-in returned no token');
    this.token = { value: j.access_token, exp: now.getTime() + (Number(j.expires_in) || 3600) * 1000 };
    return this.token.value;
  }
}
