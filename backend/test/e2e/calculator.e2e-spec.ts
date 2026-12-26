import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const KEY = 'elevator_calculator_rates';

/**
 * The lift price list of the elevator price calculator. Only an admin writes it, through the same PATCH /admin/settings
 * every other JSON setting uses. Visitors read it as it is published, without an account, or ask for one lift's range;
 * until something is priced they get `{ enabled: false }` and the storefront asks for a quotation.
 */
describe('Elevator price calculator (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());

  /** The standard package's eight-person cabin, geared with semi-automatic doors. Test values only. */
  const list = {
    version: 3,
    packages: { STANDARD: { prices: { '630': 123000 }, perFloor: 5500, maintenance: { upTo5: 700 } } },
    spreadPercent: 10,
  };
  /** The same lift on a card of the version before: line items × factors. */
  const item = (id: string, basis: string, appliesWhen: string, price: number, factors: boolean) => ({ id, labelAr: id, basis, appliesWhen, price, byTier: factors, byCapacity: factors });
  const older = {
    version: 2,
    spreadPercent: 10,
    tierFactors: { STANDARD: 1.5 },
    capacityFactors: { '630': 1.2 },
    items: [item('machine', 'FIXED', 'GEARED', 50000, true), item('doors', 'PER_STOP', 'SEMI_AUTOMATIC_DOORS', 2500, true), item('labor', 'PER_STOP', 'ALWAYS', 1000, false)],
    tiers: { STANDARD: { maintenance: { upTo5: 700 } } },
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

  it('is anonymous and disabled while nothing is priced', async () => {
    for (const path of ['config', 'price-list']) expect((await http().get(`${P}/client/calculator/${path}`).expect(200)).body).toEqual({ enabled: false });
    await save(admin, { ...list, packages: {} }).expect(200);
    for (const path of ['config', 'price-list']) expect((await http().get(`${P}/client/calculator/${path}`).expect(200)).body).toEqual({ enabled: false });
  });

  it('an admin writes the list, and visitors read it as it is published', async () => {
    await save(admin, list).expect(200);
    const row = await prisma.systemSetting.findUnique({ where: { key: KEY } });
    expect(row?.category).toBe('calculator');

    const { body } = await http().get(`${P}/client/calculator/price-list`).expect(200);
    expect(body).toMatchObject({ enabled: true, elevatorEnabled: true, maintenanceEnabled: true, updatedAt: row?.updatedAt.toISOString(), spreadPercent: 10 });
    expect(body.packages.STANDARD).toMatchObject({ doors: 'SEMI_AUTOMATIC', machine: 'GEARED', perFloor: 5500, prices: { '320': null, '450': null, '630': 123000, '1000': null } });
    expect(body.packages.PREMIUM.prices['630']).toBeNull();

    const config = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(config.body.options.STANDARD['630']).toEqual({ doors: ['SEMI_AUTOMATIC'], machines: ['GEARED'] });
    expect(config.body.options.ECONOMY['630']).toEqual({ doors: [], machines: [] });
  });

  it('a card of the version before says the same prices, and stays in the database when a new list replaces it', async () => {
    await prisma.systemSetting.create({ data: { key: KEY, value: JSON.stringify(older), category: 'calculator' } });
    const { body } = await http().get(`${P}/client/calculator/price-list`).expect(200);
    // 50000×1.5×1.2 + 6 stops × (2500×1.5×1.2 + 1000)
    expect(body.packages.STANDARD).toMatchObject({ perFloor: 5500, prices: { '630': 123000 } });
    expect(JSON.stringify(body)).not.toMatch(/items|legacy|Factor/);

    await save(admin, list).expect(200);
    const row = await prisma.systemSetting.findUnique({ where: { key: KEY } });
    expect(JSON.parse(row!.value).legacy).toEqual(older);
    expect(JSON.stringify((await http().get(`${P}/client/calculator/price-list`).expect(200)).body)).not.toContain('legacy');
  });

  it('anonymous visitors get a total range for their choices, with no breakdown', async () => {
    await save(admin, list).expect(200);
    const q = { mode: 'installation', buildingType: 'RESIDENTIAL', floors: '4', capacity: '630', tier: 'STANDARD', doorType: 'SEMI_AUTOMATIC', machineType: 'GEARED' };
    // One floor less than the building the list is written for: 123000 − 5500 = 117500.
    const res = await http().get(`${P}/client/calculator/estimate`).query(q).expect(200);
    expect(res.body).toEqual({ priced: true, stops: 5, low: 117000, high: 130000 });

    const unpriced = await http().get(`${P}/client/calculator/estimate`).query({ ...q, tier: 'PREMIUM' }).expect(200);
    expect(unpriced.body).toEqual({ priced: false });

    const m = await http()
      .get(`${P}/client/calculator/estimate`)
      .query({ mode: 'maintenance', buildingType: 'RESIDENTIAL', floors: '3', tier: 'STANDARD' })
      .expect(200);
    expect(m.body).toEqual({ priced: true, stops: 4, band: 'upTo5', low: 700, high: 770 });

    await http().get(`${P}/client/calculator/estimate`).query({ ...q, capacity: '999' }).expect(400);
  });

  it('estimates are unpriced while no list is stored', async () => {
    const res = await http()
      .get(`${P}/client/calculator/estimate`)
      .query({ mode: 'maintenance', buildingType: 'RESIDENTIAL', floors: '3', tier: 'STANDARD' })
      .expect(200);
    expect(res.body).toEqual({ priced: false });
  });

  it('logged-in customers read the same config', async () => {
    await save(admin, list).expect(200);
    const res = await http().get(`${P}/client/calculator/config`).set(auth(customer)).expect(200);
    expect(res.body.enabled).toBe(true);
  });

  it('rejects a malformed list with an Arabic message and keeps nothing', async () => {
    const res = await save(admin, { ...list, gearless: -5 }).expect(400);
    expect(JSON.stringify(res.body)).toMatch(/السالب/);
    expect(await prisma.systemSetting.findUnique({ where: { key: KEY } })).toBeNull();
  });

  it('non-admins cannot write the list (403), anonymous gets 401', async () => {
    await save(customer, list).expect(403);
    await save(trader, list).expect(403);
    await http().patch(`${P}/admin/settings`).send([{ key: KEY, value: '{}' }]).expect(401);
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('clearing the setting disables the calculator again', async () => {
    await save(admin, list).expect(200);
    await save(admin, '').expect(200);
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });
});
