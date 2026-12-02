import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const KEY = 'platform_bank_details';

/**
 * The platform's own bank account: one admin-owned record, read by every
 * screen that asks somebody to transfer money to the platform (customer
 * deposits, wallet top-ups, suppliers settling a commission invoice).
 *
 * Until an admin fills it in, the read returns null and the screens show
 * «بيانات الدفع غير متوفرة حاليًا» — never a half-filled account.
 */
describe('Platform payment details (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;

  const http = () => request(app.getHttpServer());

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

  beforeEach(async () => {
    await prisma.systemSetting.deleteMany({ where: { key: KEY } });
  });

  const save = (value: unknown) =>
    http()
      .patch(`${P}/admin/settings`)
      .set(auth(admin))
      .send([{ key: KEY, value: typeof value === 'string' ? value : JSON.stringify(value) }]);

  const read = (actor: TestActor) =>
    http().get(`${P}/platform/payment-details`).set(auth(actor));

  it('401 without a token', async () => {
    await http().get(`${P}/platform/payment-details`).expect(401);
  });

  it('returns null while no admin has configured an account', async () => {
    const res = await read(customer).expect(200);
    expect(res.body).toEqual({});
  });

  it('serves the same account to customers, suppliers and admins', async () => {
    await save({
      bankName: 'بنك مصر',
      accountName: 'Montra Lift',
      accountNumber: '1234567890',
      iban: 'EG380003000123456789012345',
      instapay: 'montra@instapay',
    }).expect(200);

    for (const actor of [customer, trader, admin]) {
      const res = await read(actor).expect(200);
      expect(res.body).toMatchObject({
        bankName: 'بنك مصر',
        accountName: 'Montra Lift',
        accountNumber: '1234567890',
        isConfigured: true,
      });
    }
  });

  it('marks a half-filled account as not configured so no screen shows it as payable', async () => {
    await save({ bankName: 'بنك مصر' }).expect(200);

    const res = await read(trader).expect(200);
    expect(res.body.isConfigured).toBe(false);
    expect(res.body.accountNumber).toBe('');
  });

  it('400s on malformed JSON instead of storing an unreadable account', async () => {
    await save('{bankName:').expect(400);
    expect(await prisma.systemSetting.findUnique({ where: { key: KEY } })).toBeNull();
  });

  it('400s on a mistyped field name', async () => {
    await save({ bankName: 'بنك مصر', acountNumber: '1' }).expect(400);
  });

  it('clears the account back to the empty state', async () => {
    await save({ bankName: 'بنك مصر', accountName: 'Montra', accountNumber: '1' }).expect(200);
    await save('').expect(200);

    const res = await read(customer).expect(200);
    expect(res.body).toEqual({});
  });

  describe('GET /public/payment-options', () => {
    const LINK = 'https://ipn.eg/S/montra/instapay/AbC123';
    const account = {
      bankName: 'بنك مصر',
      accountName: 'Montra Lift',
      accountNumber: '1234567890',
      instapay: 'montra@instapay',
    };

    afterEach(async () => {
      await prisma.systemSetting.deleteMany({
        where: { key: { in: ['order_deposit_enabled', 'order_deposit_percent'] } },
      });
    });

    it('is anonymous and reports the defaults with no bank yet', async () => {
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      // Exact shape: anything added here is readable by anyone. walletEnabled
      // (wallet_checkout_enabled, default on) and the accepted checkout
      // methods (payments/payment-provider.ts) are public by design.
      expect(res.body).toEqual({
        depositEnabled: true,
        depositPercent: 0.25,
        bank: null,
        walletEnabled: true,
        methods: ['BANK_TRANSFER'],
      });
    });

    it('carries a valid InstaPay link through admin save → public read', async () => {
      await save({ ...account, instapayLink: LINK }).expect(200);
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body.bank).toMatchObject({ ...account, instapayLink: LINK, isConfigured: true });
      const auth_ = await read(customer).expect(200);
      expect(auth_.body.instapayLink).toBe(LINK);
    });

    it('refuses to save a link that is not an https InstaPay link', async () => {
      for (const bad of ['http://ipn.eg/S/x', 'javascript:alert(1)', 'https://ipn.eg.evil.com/x']) {
        const res = await save({ ...account, instapayLink: bad });
        expect(res.status).toBe(400);
      }
    });

    it('drops a link tampered with directly in the database', async () => {
      await prisma.systemSetting.create({
        data: { key: KEY, value: JSON.stringify({ ...account, instapayLink: 'javascript:alert(1)' }) },
      });
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body.bank.instapayLink).toBe('');
    });

    it('reports FULL only when an admin switched deposits off', async () => {
      await prisma.systemSetting.create({ data: { key: 'order_deposit_enabled', value: '0' } });
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body).toMatchObject({ depositEnabled: false, depositPercent: 0 });
    });
  });
});
