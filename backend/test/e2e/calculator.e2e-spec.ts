import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const KEY = 'elevator_calculator_rates';

/**
 * The elevator price calculator's rate card. Anonymous visitors read it
 * (no phone, no login to see a price); only an admin writes it, through the
 * same PATCH /admin/settings every other JSON setting uses. Until a cell is
 * priced the storefront gets `{ enabled: false }` and shows "اطلب عرض سعر".
 */
describe('Elevator price calculator config (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());

  const card = {
    baseStops: 4,
    spreadPercent: 10,
    installation: { fixed: 1000, perStop: 100 },
    tiers: {
      STANDARD: {
        capacities: { '630': { base: 50000, perExtraStop: 2000 } },
        automaticDoorPerStop: 3000,
        gearlessFlat: 10000,
        maintenance: { upTo5: 700 },
      },
    },
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await prisma.systemSetting.deleteMany({ where: { key: KEY } });
  });

  const save = (actor: TestActor, value: unknown) =>
    http()
      .patch(`${P}/admin/settings`)
      .set(auth(actor))
      .send([{ key: KEY, value: typeof value === 'string' ? value : JSON.stringify(value) }]);

  it('is anonymous and disabled while no card is stored', async () => {
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('stays disabled for a card with no priced cell', async () => {
    await save(admin, { baseStops: 4, installation: { fixed: 1000, perStop: 100 } }).expect(200);
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('an admin fills the card and anonymous visitors get it back normalized', async () => {
    await save(admin, card).expect(200);
    const row = await prisma.systemSetting.findUnique({ where: { key: KEY } });
    expect(row?.category).toBe('calculator');

    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toMatchObject({ enabled: true, elevatorEnabled: true, maintenanceEnabled: true });
    expect(res.body.rates.tiers.STANDARD.capacities['630']).toEqual({ base: 50000, perExtraStop: 2000 });
    expect(res.body.rates.tiers.ECONOMY.capacities['320']).toEqual({ base: null, perExtraStop: null });
    expect(res.body.rates.tiers.STANDARD.maintenance).toEqual({ upTo5: 700, from6To10: null, from11: null });
  });

  it('logged-in customers read the same config', async () => {
    await save(admin, card).expect(200);
    const res = await http().get(`${P}/client/calculator/config`).set(auth(customer)).expect(200);
    expect(res.body.enabled).toBe(true);
  });

  it('rejects a malformed card with an Arabic message and keeps nothing', async () => {
    const res = await save(admin, { ...card, installation: { fixed: -5, perStop: 0 } }).expect(400);
    expect(JSON.stringify(res.body)).toMatch(/السالب/);
    expect(await prisma.systemSetting.findUnique({ where: { key: KEY } })).toBeNull();
  });

  it('non-admins cannot write the card (403), anonymous gets 401', async () => {
    await save(customer, card).expect(403);
    await save(trader, card).expect(403);
    await http().patch(`${P}/admin/settings`).send([{ key: KEY, value: '{}' }]).expect(401);
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('clearing the setting disables the calculator again', async () => {
    await save(admin, card).expect(200);
    await save(admin, '').expect(200);
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });
});
