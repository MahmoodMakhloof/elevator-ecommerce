import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, ACTOR_PASSWORD } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

const ADMIN_ORIGIN = 'https://admin.montralift.com';
const TRADER_ORIGIN = 'https://trader.montralift.com';
const CLIENT_ORIGIN = 'https://montralift.com';

/**
 * Minimal browser cookie jar: one slot per cookie NAME, last write wins —
 * exactly how a browser stores cookies for a single host (all three dashboards
 * talk to the same API host, so they share one jar).
 */
class CookieJar {
  private jar = new Map<string, string>();

  absorb(res: request.Response): void {
    const setCookie = res.headers['set-cookie'] as unknown as
      | string[]
      | undefined;
    for (const raw of setCookie ?? []) {
      const [pair] = raw.split(';');
      const idx = pair.indexOf('=');
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (value === '') {
        this.jar.delete(name);
      } else {
        this.jar.set(name, value);
      }
    }
  }

  header(): string {
    return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  names(): string[] {
    return [...this.jar.keys()];
  }
}

describe('Session isolation across dashboards (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const login = async (jar: CookieJar, email: string, origin: string) => {
    const res = await http()
      .post(`${P}/auth/login`)
      .set('Origin', origin)
      .send({ email, password: ACTOR_PASSWORD })
      .expect(200);
    jar.absorb(res);
    return res;
  };

  it('keeps the admin session alive after a trader logs in from the same browser', async () => {
    const admin = await createActor(app, 'ADMIN');
    const trader = await createActor(app, 'TRADER');
    const jar = new CookieJar();

    await login(jar, admin.email, ADMIN_ORIGIN);
    await login(jar, trader.email, TRADER_ORIGIN);

    // The admin dashboard is still open in another tab. Its next request must
    // not be answered with the trader's identity.
    await http()
      .get(`${P}/admin/stats`)
      .set('Origin', ADMIN_ORIGIN)
      .set('Cookie', jar.header())
      .expect(200);

    // ...and the trader dashboard keeps working too.
    await http()
      .get(`${P}/traders/me/balance`)
      .set('Origin', TRADER_ORIGIN)
      .set('Cookie', jar.header())
      .expect(200);
  });

  it('keeps the trader session alive after a customer logs in on the storefront', async () => {
    const trader = await createActor(app, 'TRADER');
    const customer = await createActor(app, 'CUSTOMER');
    const jar = new CookieJar();

    await login(jar, trader.email, TRADER_ORIGIN);
    await login(jar, customer.email, CLIENT_ORIGIN);

    await http()
      .get(`${P}/traders/me/balance`)
      .set('Origin', TRADER_ORIGIN)
      .set('Cookie', jar.header())
      .expect(200);
  });

  it('logging out of one dashboard does not sign the other one out', async () => {
    const admin = await createActor(app, 'ADMIN');
    const trader = await createActor(app, 'TRADER');
    const jar = new CookieJar();

    await login(jar, admin.email, ADMIN_ORIGIN);
    await login(jar, trader.email, TRADER_ORIGIN);

    const out = await http()
      .post(`${P}/auth/logout`)
      .set('Origin', TRADER_ORIGIN)
      .set('Cookie', jar.header())
      .expect(200);
    jar.absorb(out);

    await http()
      .get(`${P}/admin/stats`)
      .set('Origin', ADMIN_ORIGIN)
      .set('Cookie', jar.header())
      .expect(200);

    await http()
      .get(`${P}/traders/me/balance`)
      .set('Origin', TRADER_ORIGIN)
      .set('Cookie', jar.header())
      .expect(401);
  });

  it('an explicit X-Montra-App header wins over the request origin', async () => {
    const admin = await createActor(app, 'ADMIN');
    const trader = await createActor(app, 'TRADER');
    const jar = new CookieJar();

    // No Origin at all (native app / proxy): the header is what disambiguates.
    const adminLogin = await http()
      .post(`${P}/auth/login`)
      .set('X-Montra-App', 'admin')
      .send({ email: admin.email, password: ACTOR_PASSWORD })
      .expect(200);
    jar.absorb(adminLogin);

    const traderLogin = await http()
      .post(`${P}/auth/login`)
      .set('X-Montra-App', 'trader')
      .send({ email: trader.email, password: ACTOR_PASSWORD })
      .expect(200);
    jar.absorb(traderLogin);

    await http()
      .get(`${P}/admin/stats`)
      .set('X-Montra-App', 'admin')
      .set('Cookie', jar.header())
      .expect(200);
  });

  // montra_access_token is the storefront's live cookie. Dashboards used to
  // fall back to it for pre-split sessions; those have all expired or been
  // migrated, and the fallback let a dashboard with no session of its own run
  // on whatever customer was signed in (403s, or worse).
  it("a dashboard does not authenticate with the storefront's cookie", async () => {
    const admin = await createActor(app, 'ADMIN');

    await http()
      .get(`${P}/admin/stats`)
      .set('Origin', ADMIN_ORIGIN)
      .set('Cookie', `montra_access_token=${admin.token}`)
      .expect(401);
  });

  it("logging out of a dashboard leaves the customer's storefront session intact", async () => {
    const admin = await createActor(app, 'ADMIN');
    const customer = await createActor(app, 'CUSTOMER');
    const jar = new CookieJar();

    // One browser, signed in to the storefront and the admin panel.
    const both = `montra_admin_token=${admin.token}; montra_access_token=${customer.token}`;

    const logout = await http()
      .post(`${P}/auth/logout`)
      .set('X-Montra-App', 'admin')
      .set('Cookie', both)
      .expect(200);
    jar.absorb(logout);

    const cleared = ((logout.headers['set-cookie'] as unknown as string[]) ?? []).map(
      (raw) => raw.slice(0, raw.indexOf('=')),
    );
    expect(cleared).toContain('montra_admin_token');
    expect(cleared).not.toContain('montra_access_token');

    // The storefront session still works after the admin signed out.
    await http()
      .get(`${P}/auth/me`)
      .set('X-Montra-App', 'client')
      .set('Cookie', `montra_access_token=${customer.token}`)
      .expect(200);
  });
});

describe('Sliding session (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const setCookieNames = (res: request.Response): string[] =>
    ((res.headers['set-cookie'] as unknown as string[]) ?? []).map((raw) =>
      raw.slice(0, raw.indexOf('=')),
    );

  it('renews a customer session that is more than halfway to expiry', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const jwt = app.get(JwtService);
    // Only a sliver of life left — a browser session that has been open for
    // weeks. Short enough to count as stale under any configured JWT_EXPIRE.
    const stale = jwt.sign(
      { sub: customer.id, email: customer.email, role: 'CUSTOMER', tokenVersion: 0 },
      { expiresIn: '60s' },
    );

    const res = await http()
      .get(`${P}/auth/me`)
      .set('Origin', 'https://montralift.com')
      .set('X-Montra-App', 'client')
      .set('Cookie', `montra_access_token=${stale}`)
      .expect(200);

    expect(setCookieNames(res)).toContain('montra_access_token');
  });

  it('never renews an ADMIN session, however close to expiry (SEC-4: 12h hard cap)', async () => {
    const admin = await createActor(app, 'ADMIN');
    const jwt = app.get(JwtService);
    const stale = jwt.sign(
      { sub: admin.id, email: admin.email, role: 'ADMIN', tokenVersion: 0 },
      { expiresIn: '60s' },
    );

    const res = await http()
      .get(`${P}/admin/stats`)
      .set('Origin', 'https://admin.montralift.com')
      .set('Cookie', `montra_admin_token=${stale}`)
      .expect(200);

    expect(setCookieNames(res)).toEqual([]);
  });

  it('leaves a freshly issued session alone', async () => {
    const admin = await createActor(app, 'ADMIN');
    const jwt = app.get(JwtService);
    const fresh = jwt.sign({
      sub: admin.id,
      email: admin.email,
      role: 'ADMIN',
      tokenVersion: 0,
    });

    const res = await http()
      .get(`${P}/admin/stats`)
      .set('Origin', 'https://admin.montralift.com')
      .set('Cookie', `montra_admin_token=${fresh}`)
      .expect(200);

    expect(setCookieNames(res)).toEqual([]);
  });

  it('does not renew a session presented as a bearer token', async () => {
    const admin = await createActor(app, 'ADMIN');
    const jwt = app.get(JwtService);
    const stale = jwt.sign(
      { sub: admin.id, email: admin.email, role: 'ADMIN', tokenVersion: 0 },
      { expiresIn: '60s' },
    );

    const res = await http()
      .get(`${P}/admin/stats`)
      .set('Origin', 'https://admin.montralift.com')
      .set('Authorization', `Bearer ${stale}`)
      .expect(200);

    expect(setCookieNames(res)).toEqual([]);
  });
});
