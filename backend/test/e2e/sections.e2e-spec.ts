import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Sections (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;
  let egyptId: string;
  let cairoId: string; // active section in Egypt
  let alexId: string; // active section in Egypt (far from Cairo)
  let hiddenId: string; // inactive section in Egypt

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');

    const egypt = await prisma.sectionCountry.create({
      data: { name: 'Egypt', nameAr: 'مصر', code: 'EG', isActive: true },
    });
    egyptId = egypt.id;

    const cairo = await prisma.section.create({
      data: { name: 'Cairo', countryId: egyptId, latitude: 30.0444, longitude: 31.2357, isActive: true },
    });
    cairoId = cairo.id;

    const alex = await prisma.section.create({
      data: { name: 'Alexandria', countryId: egyptId, latitude: 31.2001, longitude: 29.9187, isActive: true },
    });
    alexId = alex.id;

    const hidden = await prisma.section.create({
      data: { name: 'Hidden', countryId: egyptId, latitude: 25.0, longitude: 32.0, isActive: false },
    });
    hiddenId = hidden.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Countries ----------------

  describe('POST /sections/countries (admin only)', () => {
    it('401: without token', async () => {
      await http().post(`${P}/sections/countries`).send({ name: 'KSA', code: 'SA' }).expect(401);
    });

    it('403: CUSTOMER cannot create a country', async () => {
      await http()
        .post(`${P}/sections/countries`)
        .set(auth(customer))
        .send({ name: 'KSA', code: 'SA' })
        .expect(403);
    });

    it('400: missing code', async () => {
      await http()
        .post(`${P}/sections/countries`)
        .set(auth(admin))
        .send({ name: 'No Code' })
        .expect(400);
    });

    it('201: creates a country; duplicate code is rejected with 400', async () => {
      const res = await http()
        .post(`${P}/sections/countries`)
        .set(auth(admin))
        .send({ name: 'Saudi Arabia', nameAr: 'السعودية', code: 'SA' })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Saudi Arabia', code: 'SA', isActive: true });

      await http()
        .post(`${P}/sections/countries`)
        .set(auth(admin))
        .send({ name: 'Duplicate', code: 'SA' })
        .expect(400);
    });
  });

  describe('GET /sections/countries/all (public)', () => {
    it('200: lists active countries with only their active sections', async () => {
      const res = await http().get(`${P}/sections/countries/all`).expect(200);

      const egypt = res.body.find((c: any) => c.id === egyptId);
      expect(egypt).toBeDefined();
      const sectionIds = egypt.sections.map((s: any) => s.id);
      expect(sectionIds).toEqual(expect.arrayContaining([cairoId, alexId]));
      expect(sectionIds).not.toContain(hiddenId);
    });
  });

  describe('GET /sections/countries/:id (public)', () => {
    it('200: returns a country with all its sections (active and inactive)', async () => {
      const res = await http().get(`${P}/sections/countries/${egyptId}`).expect(200);
      expect(res.body.id).toBe(egyptId);
      const sectionIds = res.body.sections.map((s: any) => s.id);
      expect(sectionIds).toEqual(expect.arrayContaining([cairoId, alexId, hiddenId]));
    });

    it('404: nonexistent country', async () => {
      await http().get(`${P}/sections/countries/${NIL}`).expect(404);
    });
  });

  // ---------------- Sections CRUD ----------------

  describe('POST /sections (admin only)', () => {
    it('401: without token', async () => {
      await http()
        .post(`${P}/sections`)
        .send({ name: 'Giza', countryId: egyptId, latitude: 30, longitude: 31 })
        .expect(401);
    });

    it('403: CUSTOMER cannot create a section', async () => {
      await http()
        .post(`${P}/sections`)
        .set(auth(customer))
        .send({ name: 'Giza', countryId: egyptId, latitude: 30, longitude: 31 })
        .expect(403);
    });

    it('400: latitude out of range', async () => {
      await http()
        .post(`${P}/sections`)
        .set(auth(admin))
        .send({ name: 'Bad', countryId: egyptId, latitude: 100, longitude: 31 })
        .expect(400);
    });

    it('400: longitude out of range', async () => {
      await http()
        .post(`${P}/sections`)
        .set(auth(admin))
        .send({ name: 'Bad', countryId: egyptId, latitude: 30, longitude: 200 })
        .expect(400);
    });

    it('404: unknown countryId', async () => {
      await http()
        .post(`${P}/sections`)
        .set(auth(admin))
        .send({ name: 'Nowhere', countryId: NIL, latitude: 30, longitude: 31 })
        .expect(404);
    });

    it('201: creates a section including its country', async () => {
      const res = await http()
        .post(`${P}/sections`)
        .set(auth(admin))
        .send({ name: 'Giza', nameAr: 'الجيزة', countryId: egyptId, latitude: 29.9870, longitude: 31.2118 })
        .expect(201);

      expect(res.body).toMatchObject({
        name: 'Giza',
        countryId: egyptId,
        isActive: true,
      });
      expect(res.body.country.code).toBe('EG');
    });
  });

  describe('GET /sections (public)', () => {
    it('200: lists sections with country included', async () => {
      const res = await http().get(`${P}/sections`).expect(200);
      const ids = res.body.map((s: any) => s.id);
      expect(ids).toEqual(expect.arrayContaining([cairoId, alexId, hiddenId]));
      const cairo = res.body.find((s: any) => s.id === cairoId);
      expect(cairo.country.id).toBe(egyptId);
    });

    it('200: filters by isActive=false', async () => {
      const res = await http().get(`${P}/sections?isActive=false`).expect(200);
      const ids = res.body.map((s: any) => s.id);
      expect(ids).toContain(hiddenId);
      for (const s of res.body) expect(s.isActive).toBe(false);
    });

    it('200: filters by countryId', async () => {
      const res = await http().get(`${P}/sections?countryId=${egyptId}`).expect(200);
      for (const s of res.body) expect(s.countryId).toBe(egyptId);
      expect(res.body.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('GET /sections/:id (public)', () => {
    it('200: returns section with country and traders', async () => {
      const res = await http().get(`${P}/sections/${cairoId}`).expect(200);
      expect(res.body).toMatchObject({ id: cairoId, name: 'Cairo' });
      expect(res.body.country.id).toBe(egyptId);
      expect(Array.isArray(res.body.traders)).toBe(true);
    });

    it('404: nonexistent section', async () => {
      await http().get(`${P}/sections/${NIL}`).expect(404);
    });
  });

  describe('GET /sections/by-country/:countryId (public)', () => {
    it('200: returns only active sections of the country', async () => {
      const res = await http().get(`${P}/sections/by-country/${egyptId}`).expect(200);
      const ids = res.body.map((s: any) => s.id);
      expect(ids).toEqual(expect.arrayContaining([cairoId, alexId]));
      expect(ids).not.toContain(hiddenId);
    });

    it('404: unknown country', async () => {
      await http().get(`${P}/sections/by-country/${NIL}`).expect(404);
    });
  });

  describe('PATCH /sections/:id (admin only)', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/sections/${cairoId}`).send({ name: 'x' }).expect(401);
    });

    it('403: CUSTOMER cannot update', async () => {
      await http()
        .patch(`${P}/sections/${cairoId}`)
        .set(auth(customer))
        .send({ name: 'x' })
        .expect(403);
    });

    it('404: nonexistent section', async () => {
      await http()
        .patch(`${P}/sections/${NIL}`)
        .set(auth(admin))
        .send({ name: 'x' })
        .expect(404);
    });

    it('400: latitude out of range', async () => {
      await http()
        .patch(`${P}/sections/${cairoId}`)
        .set(auth(admin))
        .send({ latitude: -91 })
        .expect(400);
    });

    it('404: unknown countryId in update', async () => {
      await http()
        .patch(`${P}/sections/${cairoId}`)
        .set(auth(admin))
        .send({ countryId: NIL })
        .expect(404);
    });

    it('200: updates and persists', async () => {
      const res = await http()
        .patch(`${P}/sections/${cairoId}`)
        .set(auth(admin))
        .send({ nameAr: 'القاهرة' })
        .expect(200);
      expect(res.body.nameAr).toBe('القاهرة');

      const db = await getPrisma(app).section.findUnique({ where: { id: cairoId } });
      expect(db!.nameAr).toBe('القاهرة');
    });
  });

  // ---------------- Distances ----------------

  describe('POST /sections/calculate-distance (admin only)', () => {
    it('401: without token', async () => {
      await http()
        .post(`${P}/sections/calculate-distance`)
        .send({ sourceSectionId: cairoId, destinationSectionId: alexId })
        .expect(401);
    });

    it('403: CUSTOMER cannot calculate', async () => {
      await http()
        .post(`${P}/sections/calculate-distance`)
        .set(auth(customer))
        .send({ sourceSectionId: cairoId, destinationSectionId: alexId })
        .expect(403);
    });

    it('404: unknown source section', async () => {
      await http()
        .post(`${P}/sections/calculate-distance`)
        .set(auth(admin))
        .send({ sourceSectionId: NIL, destinationSectionId: alexId })
        .expect(404);
    });

    it('404: unknown destination section', async () => {
      await http()
        .post(`${P}/sections/calculate-distance`)
        .set(auth(admin))
        .send({ sourceSectionId: cairoId, destinationSectionId: NIL })
        .expect(404);
    });

    it('201: computes the haversine distance Cairo->Alexandria (~181 km) and caches it', async () => {
      const res = await http()
        .post(`${P}/sections/calculate-distance`)
        .set(auth(admin))
        .send({ sourceSectionId: cairoId, destinationSectionId: alexId })
        .expect(201);

      expect(res.body.sourceSection.id).toBe(cairoId);
      expect(res.body.destinationSection.id).toBe(alexId);
      // Real-world distance is ~180 km; assert a tight window around it.
      expect(res.body.distanceKm).toBeGreaterThan(170);
      expect(res.body.distanceKm).toBeLessThan(190);

      const cached = await getPrisma(app).sectionDistance.findUnique({
        where: {
          sourceSectionId_destinationSectionId: {
            sourceSectionId: cairoId,
            destinationSectionId: alexId,
          },
        },
      });
      expect(cached).not.toBeNull();
      expect(cached!.distanceKm).toBe(res.body.distanceKm);
    });
  });

  describe('GET /sections/:id/distances (public)', () => {
    it('200: returns cached distances ordered ascending', async () => {
      // Ensure at least one cached distance exists (order-independent).
      await http()
        .post(`${P}/sections/calculate-distance`)
        .set(auth(admin))
        .send({ sourceSectionId: cairoId, destinationSectionId: alexId })
        .expect(201);

      const res = await http().get(`${P}/sections/${cairoId}/distances`).expect(200);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
      const entry = res.body.find((d: any) => d.destinationSectionId === alexId);
      expect(entry).toBeDefined();
      expect(entry.destinationSection.id).toBe(alexId);

      const kms = res.body.map((d: any) => d.distanceKm);
      expect(kms).toEqual([...kms].sort((a: number, b: number) => a - b));
    });

    it('404: unknown section', async () => {
      await http().get(`${P}/sections/${NIL}/distances`).expect(404);
    });
  });

  describe('DELETE /sections/:id (admin only)', () => {
    it('401: without token', async () => {
      await http().delete(`${P}/sections/${hiddenId}`).expect(401);
    });

    it('403: CUSTOMER cannot delete', async () => {
      await http().delete(`${P}/sections/${hiddenId}`).set(auth(customer)).expect(403);
    });

    it('404: nonexistent section', async () => {
      await http().delete(`${P}/sections/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: admin deletes; section is gone afterwards', async () => {
      await http().delete(`${P}/sections/${hiddenId}`).set(auth(admin)).expect(200);
      await http().get(`${P}/sections/${hiddenId}`).expect(404);
    });
  });
});
