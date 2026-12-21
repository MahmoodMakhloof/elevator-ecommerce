import { GoogleTokenSource, readGoogleAuth, readGoogleOAuth } from './google-auth';
import { readGscConfig, SearchConsoleClient } from './search-console.client';
import { mapBreakdown, readGa4Config } from './analytics.service';

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as any;
const oauthEnv = { GOOGLE_OAUTH_CLIENT_ID: 'cid', GOOGLE_OAUTH_CLIENT_SECRET: 'csecret', GOOGLE_OAUTH_REFRESH_TOKEN: 'rtok' };

describe('Google sign-in: service account or the owner OAuth refresh token', () => {
  it('reads the OAuth trio only when all three are set', () => {
    expect(readGoogleOAuth(oauthEnv as any)).toEqual({ clientId: 'cid', clientSecret: 'csecret', refreshToken: 'rtok' });
    expect(readGoogleOAuth({ GOOGLE_OAUTH_CLIENT_ID: 'cid' } as any)).toBeNull();
    expect(readGoogleAuth(oauthEnv as any)?.kind).toBe('oauth');
    expect(readGoogleAuth({} as any)).toBeNull();
    // The owner's sign-in wins over a service account key Google never let us add.
    expect(readGoogleAuth({ ...oauthEnv, GSC_SERVICE_ACCOUNT_JSON: 'not-a-key' } as any)?.kind).toBe('oauth');
  });

  it('Search Console runs on the OAuth sign-in when there is no service account', () => {
    const cfg = readGscConfig({ ...oauthEnv, GSC_SITE_URL: 'sc-domain:montralift.com' } as any);
    expect(cfg?.siteUrl).toBe('sc-domain:montralift.com');
    expect(cfg?.oauth?.clientId).toBe('cid');
    expect(cfg?.account).toBeUndefined();
    expect(readGscConfig(oauthEnv as any)).toBeNull();
  });

  it('exchanges the refresh token once and reuses the access token', async () => {
    const bodies: string[] = [];
    const fake: any = async (url: string, init: any) => {
      if (url.includes('oauth2')) {
        bodies.push(String(init.body));
        return json({ access_token: 'acc', expires_in: 3600 });
      }
      return json({ rows: [] });
    };
    const client = new SearchConsoleClient({ oauth: readGoogleOAuth(oauthEnv as any)!, siteUrl: 'sc-domain:montralift.com' }, fake);
    await client.fetchDay('2026-12-07');
    await client.fetchDay('2026-12-06');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('grant_type=refresh_token');
    expect(bodies[0]).toContain('refresh_token=rtok');
  });

  it('says to mint a new token when Google refuses it, without the secrets', async () => {
    const src = new GoogleTokenSource({ kind: 'oauth', oauth: readGoogleOAuth(oauthEnv as any)! }, 'scope', (async () => json({ error: 'invalid_grant' }, 400)) as any);
    const err = await src.accessToken().catch((e) => e);
    expect(String(err.message)).toMatch(/mint a new one/);
    expect(String(err.message)).not.toContain('csecret');
    expect(String(err.message)).not.toContain('rtok');
  });
});

describe('GA4 overview helpers', () => {
  it('needs a numeric property id and a sign-in', () => {
    expect(readGa4Config({ ...oauthEnv, GA4_PROPERTY_ID: '123456789' } as any)?.propertyId).toBe('123456789');
    expect(readGa4Config({ ...oauthEnv, GA4_PROPERTY_ID: 'properties/123456789' } as any)?.propertyId).toBe('123456789');
    expect(readGa4Config({ ...oauthEnv, GA4_PROPERTY_ID: 'G-ABC123' } as any)).toBeNull();
    expect(readGa4Config({ GA4_PROPERTY_ID: '123456789' } as any)).toBeNull();
  });

  it('maps report rows', () => {
    expect(
      mapBreakdown({ rows: [{ dimensionValues: [{ value: 'Organic Search' }], metricValues: [{ value: '120' }, { value: '90' }] }, { metricValues: [{ value: '3' }] }] }),
    ).toEqual([
      { key: 'Organic Search', sessions: 120, users: 90 },
      { key: '(not set)', sessions: 3, users: 0 },
    ]);
  });
});
