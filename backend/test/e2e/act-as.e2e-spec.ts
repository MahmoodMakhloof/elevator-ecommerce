import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { LoginLinkService } from '../../src/auth/login-link.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { auth, createActor, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const STORE = 'https://montralift.com';
const PHONE = '+201012345678';

/** Someone calls: the admin does it on their account, and they find it when they sign in. */
describe('An admin working as a customer (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: TestActor;
  let actCookie: string;
  let customerId: string;
  const http = () => request(app.getHttpServer());
  const asCustomer = (r: request.Test) => r.set('Origin', STORE).set('x-montra-app', 'client').set('Cookie', actCookie);
  const setCookies = (res: request.Response) => ([] as string[]).concat((res.headers['set-cookie'] as unknown as string[]) ?? []);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
  });
  afterAll(async () => {
    await app?.close();
  });

  it('is for admins only', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const finance = await createActor(app, 'FINANCE');
    for (const who of [customer, finance]) await http().post(`${P}/admin/act-as`).set(auth(who)).send({ phone: PHONE, name: 'x' }).expect(403);
    await http().post(`${P}/admin/act-as`).set(auth(admin)).send({ userId: finance.id }).expect(409);
  });

  it('opens the account of a new number and starts a separate session', async () => {
    const res = await http().post(`${P}/admin/act-as`).set(auth(admin)).send({ phone: '01012345678', countryCode: 'EG', name: 'أحمد سعيد', path: '/used/new' }).expect(200);
    expect(res.body.account).toMatchObject({ name: 'أحمد سعيد', role: 'CUSTOMER', created: true });
    expect(res.body.url).toMatch(/\/used\/new$/);
    expect(res.body.token).toBeUndefined();
    customerId = res.body.account.id;
    const cookie = setCookies(res).find((c) => c.startsWith('montra_act_client='));
    expect(cookie).toMatch(/HttpOnly/i);
    actCookie = cookie!.split(';')[0];
  });

  it('is the customer, with the admin named', async () => {
    const me = await asCustomer(http().get(`${P}/auth/me`)).expect(200);
    expect(me.body).toMatchObject({ id: customerId, loginPhone: PHONE, actingAdmin: { name: expect.any(String) } });
  });

  it('writes on the customer account and logs the admin', async () => {
    await asCustomer(http().post(`${P}/users/addresses`)).send({ label: 'المخزن', street: 'شارع النصر', city: 'منوف', governorate: 'المنوفية' }).expect(201);
    expect(await prisma.address.count({ where: { userId: customerId } })).toBe(1);
    let row: { userId: string | null } | null = null;
    for (let i = 0; i < 20 && !row; i++) {
      row = await prisma.activityLog.findFirst({ where: { action: 'act_as.write', entityId: customerId } });
      if (!row) await new Promise((r) => setTimeout(r, 50));
    }
    expect(row?.userId).toBe(admin.id);
  });

  it('cannot touch sign-in details or take wallet money out', async () => {
    const pass = await asCustomer(http().patch(`${P}/auth/change-password`)).send({ currentPassword: 'x', newPassword: 'Password123!' }).expect(403);
    expect(pass.body.code).toBe('ACT_AS_BLOCKED');
    for (const path of ['/wallet/withdrawals', '/auth/otp/link', '/auth/email/verify', '/auth/totp/enroll', '/auth/me/delete', '/client/whatsapp/link-code', '/business/team/invite', '/devices']) {
      const res = await asCustomer(http().post(`${P}${path}`)).send({});
      expect([path, res.status, res.body.code]).toEqual([path, 403, 'ACT_AS_BLOCKED']);
    }
  });

  it('ends at once when the admin is disabled', async () => {
    await prisma.user.update({ where: { id: admin.id }, data: { isActive: false } });
    await asCustomer(http().get(`${P}/auth/me`)).expect(401);
    await prisma.user.update({ where: { id: admin.id }, data: { isActive: true } });
    await asCustomer(http().get(`${P}/auth/me`)).expect(200);
  });

  it('signing in later opens the SAME account with its history, once per link', async () => {
    const { url } = await app.get(LoginLinkService, { strict: false }).create(customerId, '/profile');
    const token = url.split('#')[1];
    const res = await http().post(`${P}/auth/link/consume`).set('Origin', STORE).set('x-montra-app', 'client').send({ token }).expect(200);
    expect(res.body).toMatchObject({ user: { id: customerId }, path: '/profile' });
    const own = setCookies(res).find((c) => c.startsWith('montra_access_token='))!.split(';')[0];
    const list = await http().get(`${P}/users/addresses`).set('Origin', STORE).set('x-montra-app', 'client').set('Cookie', own).expect(200);
    expect(list.body).toHaveLength(1);
    const me = await http().get(`${P}/auth/me`).set('Origin', STORE).set('x-montra-app', 'client').set('Cookie', own).expect(200);
    expect(me.body.actingAdmin).toBeUndefined();
    expect((await prisma.user.findUnique({ where: { id: customerId } }))?.claimedAt).toBeTruthy();
    await http().post(`${P}/auth/link/consume`).send({ token }).expect(401);
  });
});
