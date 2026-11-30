import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * The public "join as a supplier / cabin factory" form on the storefront and
 * the admin review queue behind it. Applying never creates an account: the
 * platform reviews it and creates the account itself.
 */
describe('Partner applications (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;
  const http = () => request(app.getHttpServer());

  const valid = (over: Record<string, unknown> = {}) => ({
    kind: 'SUPPLIER',
    companyName: 'النور لقطع غيار المصاعد',
    contactName: 'محمد النور',
    phone: '01012345678',
    email: 'info@elnour.example.com',
    governorate: 'القاهرة',
    city: 'العباسية',
    commercialRecord: '123456',
    specialties: 'موتورات وأبواب أوتوماتيك',
    message: 'عندنا مخزن في العباسية',
    website: '',
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /partner-applications (public)', () => {
    it('accepts an application without a session, stores it as NEW and notifies the admins', async () => {
      const res = await http().post(`${P}/partner-applications`).send(valid()).expect(201);
      expect(res.body).toEqual({ ok: true, reference: expect.stringMatching(/^PA-[A-Z0-9]{6}$/) });

      const row = await prisma.partnerApplication.findUniqueOrThrow({ where: { reference: res.body.reference } });
      expect(row).toMatchObject({
        kind: 'SUPPLIER',
        status: 'NEW',
        companyName: 'النور لقطع غيار المصاعد',
        phone: '+201012345678',
        countryCode: 'EG',
        email: 'info@elnour.example.com',
      });

      const note = await prisma.notification.findFirst({
        where: { type: 'PARTNER_APPLICATION_SUBMITTED' },
        orderBy: { createdAt: 'desc' },
      });
      expect(note).toMatchObject({ userId: null, traderId: null, link: '/dashboard/partner-applications' });
      expect(note!.message).toContain('النور لقطع غيار المصاعد');
    });

    it('never creates a user or a supplier profile', async () => {
      const users = await prisma.user.count();
      const traders = await prisma.traderProfile.count();
      await http()
        .post(`${P}/partner-applications`)
        .send(valid({ kind: 'CABIN_FACTORY', phone: '01112223334', companyName: 'رويال لتصنيع الكبائن' }))
        .expect(201);
      expect(await prisma.user.count()).toBe(users);
      expect(await prisma.traderProfile.count()).toBe(traders);
    });

    it('normalises the phone to E.164: Arabic digits, spaces and a +20 prefix', async () => {
      const res = await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '+20 ١٠٩ ٨٧٦ ٥٤٣٢', companyName: 'شركة الأرقام' }))
        .expect(201);
      const row = await prisma.partnerApplication.findUniqueOrThrow({ where: { reference: res.body.reference } });
      expect(row.phone).toBe('+201098765432');
    });

    it('accepts any Arab country: a Saudi local number with countryCode SA, and the export countries', async () => {
      const res = await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '0512345678', countryCode: 'sa', servedCountries: ['ae', 'SA'], companyName: 'مصاعد الرياض' }))
        .expect(201);
      const row = await prisma.partnerApplication.findUniqueOrThrow({ where: { reference: res.body.reference } });
      expect(row).toMatchObject({ phone: '+966512345678', countryCode: 'SA', servedCountries: ['AE'] });
    });

    it('accepts an international number outside the Arab world', async () => {
      await http().post(`${P}/partner-applications`).send(valid({ phone: '+14155550100', companyName: 'Lift Parts USA' })).expect(201);
    });

    it('a repeat submission of the same phone and kind returns the same reference', async () => {
      const body = valid({ phone: '01255554444', companyName: 'شركة المرة الأولى' });
      const first = await http().post(`${P}/partner-applications`).send(body).expect(201);
      const again = await http()
        .post(`${P}/partner-applications`)
        .send({ ...body, companyName: 'شركة المرة التانية' })
        .expect(201);
      expect(again.body.reference).toBe(first.body.reference);
      expect(await prisma.partnerApplication.count({ where: { phone: '+201255554444' } })).toBe(1);
    });

    it('the same phone may apply as a factory too (a different kind is a different application)', async () => {
      await http().post(`${P}/partner-applications`).send(valid({ phone: '01533332222' })).expect(201);
      await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '01533332222', kind: 'CABIN_FACTORY' }))
        .expect(201);
      expect(await prisma.partnerApplication.count({ where: { phone: '+201533332222' } })).toBe(2);
    });

    it('a filled honeypot is accepted silently and stored nowhere', async () => {
      const before = await prisma.partnerApplication.count();
      const res = await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '01077778888', website: 'http://spam.example' }))
        .expect(201);
      expect(res.body.ok).toBe(true);
      expect(await prisma.partnerApplication.count()).toBe(before);
    });

    it.each([
      ['an unknown kind', { kind: 'ADMIN' }],
      ['no company name', { companyName: '' }],
      ['no contact name', { contactName: ' ' }],
      ['a landline', { phone: '0223456789' }],
      ['a Saudi local number read as Egyptian', { phone: '0512345678' }],
      ['an unknown country', { countryCode: 'XX' }],
      ['letters in the phone', { phone: 'call me' }],
      ['a bad email', { email: 'not-an-email' }],
      ['no governorate', { governorate: '' }],
      ['an oversized message', { message: 'x'.repeat(1001) }],
      ['an unexpected field', { role: 'ADMIN' }],
    ])('400 for %s', async (_label, over) => {
      const before = await prisma.partnerApplication.count();
      await http().post(`${P}/partner-applications`).send(valid(over)).expect(400);
      expect(await prisma.partnerApplication.count()).toBe(before);
    });

    it('an empty optional email is treated as missing', async () => {
      const res = await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '01066665555', email: '' }))
        .expect(201);
      const row = await prisma.partnerApplication.findUniqueOrThrow({ where: { reference: res.body.reference } });
      expect(row.email).toBeNull();
    });
  });

  describe('admin review queue', () => {
    let appId: string;

    beforeAll(async () => {
      const res = await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '01011112222', companyName: 'مراجعة الإدارة', kind: 'CABIN_FACTORY' }))
        .expect(201);
      appId = (await prisma.partnerApplication.findUniqueOrThrow({ where: { reference: res.body.reference } })).id;
    });

    it('only admins can list or update applications', async () => {
      await http().get(`${P}/admin/partner-applications`).expect(401);
      for (const who of [trader, customer]) {
        await http().get(`${P}/admin/partner-applications`).set(auth(who)).expect(403);
        await http()
          .patch(`${P}/admin/partner-applications/${appId}`)
          .set(auth(who))
          .send({ status: 'APPROVED' })
          .expect(403);
      }
    });

    it('lists newest first with counts per status, filtered by status and kind', async () => {
      const all = await http().get(`${P}/admin/partner-applications`).set(auth(admin)).expect(200);
      expect(all.body.total).toBeGreaterThan(0);
      expect(all.body.items[0].companyName).toBe('مراجعة الإدارة');
      expect(all.body.counts).toMatchObject({ NEW: all.body.total, CONTACTED: 0, APPROVED: 0, REJECTED: 0 });

      const factories = await http()
        .get(`${P}/admin/partner-applications?kind=CABIN_FACTORY`)
        .set(auth(admin))
        .expect(200);
      expect(factories.body.items.every((a: any) => a.kind === 'CABIN_FACTORY')).toBe(true);

      const page = await http().get(`${P}/admin/partner-applications?limit=2&page=1`).set(auth(admin)).expect(200);
      expect(page.body.items).toHaveLength(2);

      await http().get(`${P}/admin/partner-applications?status=BOGUS`).set(auth(admin)).expect(400);
    });

    it('moves an application through the review and records who reviewed it', async () => {
      const contacted = await http()
        .patch(`${P}/admin/partner-applications/${appId}`)
        .set(auth(admin))
        .send({ status: 'CONTACTED', adminNotes: 'كلمناه وهيبعت السجل التجاري' })
        .expect(200);
      expect(contacted.body).toMatchObject({
        id: appId,
        status: 'CONTACTED',
        adminNotes: 'كلمناه وهيبعت السجل التجاري',
        reviewedBy: { id: admin.id },
      });
      expect(contacted.body.reviewedAt).toBeTruthy();

      const list = await http()
        .get(`${P}/admin/partner-applications?status=CONTACTED`)
        .set(auth(admin))
        .expect(200);
      expect(list.body.items.map((a: any) => a.id)).toContain(appId);
      expect(list.body.counts.CONTACTED).toBe(1);

      await http()
        .patch(`${P}/admin/partner-applications/${appId}`)
        .set(auth(admin))
        .send({ status: 'APPROVED' })
        .expect(200);
      const row = await prisma.partnerApplication.findUniqueOrThrow({ where: { id: appId } });
      expect(row.status).toBe('APPROVED');
      // Notes are kept when only the status changes.
      expect(row.adminNotes).toBe('كلمناه وهيبعت السجل التجاري');
    });

    it('a repeat after review is a new application, not a replay of the reviewed one', async () => {
      const res = await http()
        .post(`${P}/partner-applications`)
        .send(valid({ phone: '01011112222', companyName: 'مراجعة الإدارة', kind: 'CABIN_FACTORY' }))
        .expect(201);
      const row = await prisma.partnerApplication.findUniqueOrThrow({ where: { reference: res.body.reference } });
      expect(row.id).not.toBe(appId);
      expect(row.status).toBe('NEW');
    });

    it('404 for an unknown application; 400 for a bad status or oversized notes', async () => {
      await http()
        .patch(`${P}/admin/partner-applications/${NIL}`)
        .set(auth(admin))
        .send({ status: 'CONTACTED' })
        .expect(404);
      await http()
        .patch(`${P}/admin/partner-applications/${appId}`)
        .set(auth(admin))
        .send({ status: 'DELETED' })
        .expect(400);
      await http()
        .patch(`${P}/admin/partner-applications/${appId}`)
        .set(auth(admin))
        .send({ adminNotes: 'x'.repeat(1001) })
        .expect(400);
    });
  });
});
