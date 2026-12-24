import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1';

/** «المؤشرات»: what counts as a visitor, and starting the count afresh without losing what came before. */
describe('Admin metrics (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;

  const visit = (anonymousId: string, userAgent = PHONE) =>
    request(app.getHttpServer())
      .post(`${P}/analytics/events`)
      .set('User-Agent', userAgent)
      .send({ surface: 'WEB_CLIENT', anonymousId, events: [{ name: 'screen_view', props: { screen: '/items' } }] })
      .expect(202);
  const visitors = async (query = '') => {
    const { body } = await request(app.getHttpServer()).get(`${P}/admin/metrics${query}`).set(auth(admin)).expect(200);
    return { site: body.activeUsers.bySurface.find((s: any) => s.surface === 'WEB_CLIENT').users, countFrom: body.countFrom };
  };

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  it('counts a visitor, and not a crawler', async () => {
    await visit('visitor-0001');
    const bot = await visit('crawler-0001', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
    expect(bot.body).toMatchObject({ accepted: 0 });
    expect(await visitors()).toEqual({ site: 1, countFrom: null });
  });

  it('only an admin may start the count again', async () => {
    await request(app.getHttpServer()).post(`${P}/admin/metrics/restart`).set(auth(customer)).expect(403);
    await request(app.getHttpServer()).post(`${P}/admin/metrics/restart`).expect(401);
  });

  it('starts from zero, keeps what came before, and counts what comes after', async () => {
    const { body } = await request(app.getHttpServer()).post(`${P}/admin/metrics/restart`).set(auth(admin)).expect(200);
    expect(await visitors()).toEqual({ site: 0, countFrom: body.countFrom });
    expect((await visitors('?all=1')).site).toBe(1);

    await visit('visitor-0002');
    expect((await visitors()).site).toBe(1);
    expect((await visitors('?all=1')).site).toBe(2);
    expect(await getPrisma(app).analyticsEvent.count({ where: { surface: 'WEB_CLIENT' } })).toBe(2);
  });
});
