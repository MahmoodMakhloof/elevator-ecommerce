import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const KEY = 'elevator_calculator_rates';

/**
 * The elevator price calculator's rate card. Anonymous visitors get a total
 * range from it (no phone, no login to see a price) but never the card
 * itself; only an admin writes it, through the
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

  const item = (id: string, patch: Record<string, unknown>) => ({
    id,
    labelAr: id,
    basis: 'FIXED',
    appliesWhen: 'ALWAYS',
    price: null,
    byTier: false,
    byCapacity: false,
    ...patch,
  });

  /** STANDARD × 630, geared with semi-automatic doors. Test values only. */
  const card = {
    version: 2,
    spreadPercent: 10,
    tierFactors: { STANDARD: 1.5 },
    capacityFactors: { '630': 1.2 },
    items: [
      item('machine', { appliesWhen: 'GEARED', price: 50000, byTier: true, byCapacity: true }),
      item('doors', { basis: 'PER_STOP', appliesWhen: 'SEMI_AUTOMATIC_DOORS', price: 3000, byTier: true }),
      item('labor', { basis: 'PER_STOP', price: 1000 }),
    ],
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

  it('is anonymous and disabled while no card is stored', async () => {
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('stays disabled for a card with no priced cell', async () => {
    await save(admin, { version: 2, items: [item('labor', { basis: 'PER_STOP' })] }).expect(200);
    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('an admin fills the card and anonymous visitors get only what is priced, never a price', async () => {
    await save(admin, card).expect(200);
    const row = await prisma.systemSetting.findUnique({ where: { key: KEY } });
    expect(row?.category).toBe('calculator');

    const res = await http().get(`${P}/client/calculator/config`).expect(200);
    expect(res.body).toMatchObject({ enabled: true, elevatorEnabled: true, maintenanceEnabled: true });
    expect(res.body.rates).toBeUndefined();
    expect(res.body.options.STANDARD['630']).toEqual({ doors: ['SEMI_AUTOMATIC'], machines: ['GEARED'] });
    expect(res.body.options.ECONOMY['630']).toEqual({ doors: [], machines: [] });
    // No number as a value (capacity keys like "1000" are fine), no item.
    expect(JSON.stringify(res.body)).not.toMatch(/:-?\d|labor|"machine"|price|Factor/);
  });

  it('anonymous visitors get a total range for their choices, with no breakdown', async () => {
    await save(admin, card).expect(200);
    const q = { mode: 'installation', buildingType: 'RESIDENTIAL', floors: '4', capacity: '630', tier: 'STANDARD', doorType: 'SEMI_AUTOMATIC', machineType: 'GEARED' };
    // 50000×1.5×1.2 = 90000 + 5 stops × (3000×1.5 + 1000) = 117500 → 117000 – 130000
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

  it('estimates are unpriced while no card is stored', async () => {
    const res = await http()
      .get(`${P}/client/calculator/estimate`)
      .query({ mode: 'maintenance', buildingType: 'RESIDENTIAL', floors: '3', tier: 'STANDARD' })
      .expect(200);
    expect(res.body).toEqual({ priced: false });
  });

  it('logged-in customers read the same config', async () => {
    await save(admin, card).expect(200);
    const res = await http().get(`${P}/client/calculator/config`).set(auth(customer)).expect(200);
    expect(res.body.enabled).toBe(true);
  });

  it('rejects a malformed card with an Arabic message and keeps nothing', async () => {
    const res = await save(admin, { ...card, items: [item('labor', { price: -5 })] }).expect(400);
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
