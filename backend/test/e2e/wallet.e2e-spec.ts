import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

/**
 * Customer Wallet (src/wallet/*).
 * Routes:
 *   GET  /wallet                          Roles(CUSTOMER) — balance summary
 *   GET  /wallet/transactions             Roles(CUSTOMER)
 *   GET  /wallet/topups                   Roles(CUSTOMER)
 *   POST /wallet/topups                   Roles(CUSTOMER)
 *   POST /wallet/topups/:id/receipt       Roles(CUSTOMER)
 *   POST /wallet/topups/:id/cancel        Roles(CUSTOMER)
 *   GET  /admin/wallet/topups             Roles(FINANCE|ADMIN) — review queue
 *   POST /admin/wallet/topups/:id/confirm Roles(FINANCE|ADMIN) — idempotent credit
 *   POST /admin/wallet/topups/:id/reject  Roles(FINANCE|ADMIN)
 *   GET  /admin/wallet/:userId            Roles(FINANCE|ADMIN)
 *   POST /admin/wallet/:userId/credit     Roles(FINANCE|ADMIN)
 *   POST /admin/wallet/:userId/debit      Roles(FINANCE|ADMIN)
 */
describe('Wallet (e2e)', () => {
  let app: INestApplication;
  let prisma: any;
  let customer: TestActor;
  let other: TestActor;
  let finance: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    other = await createActor(app, 'CUSTOMER');
    finance = await createActor(app, 'FINANCE');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('new wallet starts at 0, not in debt', async () => {
    const res = await http().get(`${P}/wallet`).set(auth(customer)).expect(200);
    expect(res.body.balance).toBe(0);
    expect(res.body.isInDebt).toBe(false);
    expect(res.body.currency).toBe('EGP');
  });

  it('full top-up lifecycle credits the balance', async () => {
    const create = await http()
      .post(`${P}/wallet/topups`)
      .set(auth(customer))
      .send({ amount: 5000, method: 'INSTAPAY' })
      .expect(201);
    const topupId = create.body.topup.id;
    expect(create.body.topup.status).toBe('PENDING');
    expect(create.body.topup.referenceCode).toMatch(/^WALLET-/);

    await http()
      .post(`${P}/wallet/topups/${topupId}/receipt`)
      .set(auth(customer))
      .send({ proofImageUrl: 'https://api.montralift.com/api/v1/files/receipts/1700000000000-ab.png' })
      .expect(201);

    // A customer cannot confirm; only FINANCE/ADMIN.
    await http()
      .post(`${P}/admin/wallet/topups/${topupId}/confirm`)
      .set(auth(customer))
      .expect(403);

    await http()
      .post(`${P}/admin/wallet/topups/${topupId}/confirm`)
      .set(auth(finance))
      .expect(201);

    const after = await http().get(`${P}/wallet`).set(auth(customer)).expect(200);
    expect(after.body.balance).toBe(5000);

    // Ledger shows the TOPUP credit.
    const txns = await http().get(`${P}/wallet/transactions`).set(auth(customer)).expect(200);
    expect(txns.body.data[0]).toEqual(
      expect.objectContaining({ type: 'CREDIT', reason: 'TOPUP', amount: 5000 }),
    );
  });

  it('double-confirm is rejected (idempotent), no second credit', async () => {
    const create = await http()
      .post(`${P}/wallet/topups`)
      .set(auth(customer))
      .send({ amount: 100 })
      .expect(201);
    const id = create.body.topup.id;

    await http()
      .post(`${P}/wallet/topups/${id}/receipt`)
      .set(auth(customer))
      .send({ proofImageUrl: 'https://api.montralift.com/api/v1/files/receipts/1700000000001-abab.png' })
      .expect(201);

    await http().post(`${P}/admin/wallet/topups/${id}/confirm`).set(auth(finance)).expect(201);
    await http().post(`${P}/admin/wallet/topups/${id}/confirm`).set(auth(finance)).expect(400);

    // Balance reflects exactly one 100 credit on top of the previous 5000.
    const after = await http().get(`${P}/wallet`).set(auth(customer)).expect(200);
    expect(after.body.balance).toBe(5100);
  });

  it('finance manual debit pushes the wallet negative (debt), credit restores it', async () => {
    await http()
      .post(`${P}/admin/wallet/${other.id}/debit`)
      .set(auth(finance))
      .send({ amount: 300, reason: 'DEPOSIT_FORFEIT', note: 'abandoned large order' })
      .expect(201);

    const w = await http().get(`${P}/wallet`).set(auth(other)).expect(200);
    expect(w.body.balance).toBe(-300);
    expect(w.body.isInDebt).toBe(true);

    await http()
      .post(`${P}/admin/wallet/${other.id}/credit`)
      .set(auth(finance))
      .send({ amount: 300, reason: 'ADJUSTMENT', note: 'settled offline' })
      .expect(201);

    const w2 = await http().get(`${P}/wallet`).set(auth(other)).expect(200);
    expect(w2.body.balance).toBe(0);
    expect(w2.body.isInDebt).toBe(false);
  });

  it('manual debit requires a note', async () => {
    await http()
      .post(`${P}/admin/wallet/${other.id}/debit`)
      .set(auth(finance))
      .send({ amount: 50, reason: 'ADJUSTMENT', note: '' })
      .expect(400);
  });

  it('manual credit rejects a debit-only reason', async () => {
    await http()
      .post(`${P}/admin/wallet/${other.id}/credit`)
      .set(auth(finance))
      .send({ amount: 50, reason: 'PENALTY_FAILED_DELIVERY', note: 'x' })
      .expect(400);
  });

  it('a customer cannot read the admin wallet view', async () => {
    await http().get(`${P}/admin/wallet/${customer.id}`).set(auth(other)).expect(403);
  });

  it('a customer cannot attach a receipt to another customer\'s top-up', async () => {
    const create = await http()
      .post(`${P}/wallet/topups`)
      .set(auth(customer))
      .send({ amount: 200 })
      .expect(201);
    await http()
      .post(`${P}/wallet/topups/${create.body.topup.id}/receipt`)
      .set(auth(other))
      .send({ proofImageUrl: 'https://api.montralift.com/api/v1/files/receipts/1700000000002-ababab.png' })
      .expect(403);
  });

  it('finance can reject a submitted top-up without crediting', async () => {
    const create = await http()
      .post(`${P}/wallet/topups`)
      .set(auth(other))
      .send({ amount: 999 })
      .expect(201);
    const id = create.body.topup.id;
    await http()
      .post(`${P}/wallet/topups/${id}/receipt`)
      .set(auth(other))
      .send({ proofImageUrl: 'https://api.montralift.com/api/v1/files/receipts/1700000000003-abababab.png' })
      .expect(201);
    const rejected = await http()
      .post(`${P}/admin/wallet/topups/${id}/reject`)
      .set(auth(finance))
      .send({ reason: 'no funds received' })
      .expect(201);
    expect(rejected.body.status).toBe('REJECTED');

    const w = await http().get(`${P}/wallet`).set(auth(other)).expect(200);
    expect(w.body.balance).toBe(0);
  });
});
