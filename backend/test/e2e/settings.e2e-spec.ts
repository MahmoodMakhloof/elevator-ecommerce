import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('Settings (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------------------------------------------------------
  // Auth boundary: whole controller is ADMIN-only
  // ---------------------------------------------------------------
  describe('access control', () => {
    it('401: read without token', async () => {
      await http().get(`${P}/company-settings/all`).expect(401);
    });

    it('403: CUSTOMER cannot read settings', async () => {
      await http()
        .get(`${P}/company-settings/all`)
        .set(auth(customer))
        .expect(403);
    });

    it('403: TRADER cannot write settings', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(trader))
        .send({ settings: [{ key: 'company.name', value: 'Evil Corp' }] })
        .expect(403);
    });

    it('401: write without token', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .send({ settings: [{ key: 'company.name', value: 'Anon Corp' }] })
        .expect(401);
    });
  });

  // ---------------------------------------------------------------
  // POST /company-settings/batch — payload validation
  // ---------------------------------------------------------------
  describe('POST /company-settings/batch validation', () => {
    it('400: payload is neither array nor { settings: [...] }', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(admin))
        .send({ settings: 'not-an-array' })
        .expect(400);
    });

    it('400: entries without a valid key are all rejected', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(admin))
        .send({ settings: [{ value: 'orphan' }, { key: '   ', value: 'blank' }] })
        .expect(400);
    });

    it('400: empty array', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(admin))
        .send([])
        .expect(400);
    });
  });

  // ---------------------------------------------------------------
  // Write then read back
  // ---------------------------------------------------------------
  describe('write/read round-trip', () => {
    it('201: writes settings ({settings:[...]} form) and reads them back', async () => {
      const res = await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(admin))
        .send({
          settings: [
            { key: 'company.name', value: 'Montra Lifts' },
            { key: 'company.phone', value: '+201000000000' },
          ],
        })
        .expect(201);
      expect(res.body.length).toBe(2);

      const all = await http()
        .get(`${P}/company-settings/all`)
        .set(auth(admin))
        .expect(200);
      const byKey = Object.fromEntries(all.body.map((s: any) => [s.key, s.value]));
      expect(byKey['company.name']).toBe('Montra Lifts');
      expect(byKey['company.phone']).toBe('+201000000000');
    });

    it('201: bare-array form upserts (overwrite existing value)', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(admin))
        .send([{ key: 'company.name', value: 'Montra Lifts v2' }])
        .expect(201);

      const res = await http()
        .get(`${P}/company-settings/keys?keys=company.name`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].value).toBe('Montra Lifts v2');
    });

    it('200: GET /keys filters to requested keys only', async () => {
      const res = await http()
        .get(`${P}/company-settings/keys?keys=company.phone`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.map((s: any) => s.key)).toEqual(['company.phone']);
    });

    it('200: GET /keys without query returns all settings (empty filter)', async () => {
      const res = await http()
        .get(`${P}/company-settings/keys`)
        .set(auth(admin))
        .expect(200);
      // keys="" -> empty array -> service returns full list
      expect(res.body.length).toBeGreaterThanOrEqual(2);
    });

    it('201: non-string values are stringified, null becomes empty string', async () => {
      await http()
        .post(`${P}/company-settings/batch`)
        .set(auth(admin))
        .send({
          settings: [
            { key: 'commission.rate', value: 2.5 },
            { key: 'company.tagline', value: null },
          ],
        })
        .expect(201);

      const res = await http()
        .get(`${P}/company-settings/keys?keys=commission.rate,company.tagline`)
        .set(auth(admin))
        .expect(200);
      const byKey = Object.fromEntries(res.body.map((s: any) => [s.key, s.value]));
      expect(byKey['commission.rate']).toBe('2.5');
      expect(byKey['company.tagline']).toBe('');
    });
  });
});
