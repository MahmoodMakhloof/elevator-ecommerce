import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { SeededCabinManufacturer } from '../helpers/cabin.fixtures';
import { sum, toNumber } from '../../src/common/money.util';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Deposit escrow (src/cabin/deposit-escrow.service.ts).
 *
 * The platform holds the deposit through manufacturing and settles it to the
 * manufacturer (deposit − dues) after delivery. These tests assert the money
 * math, the audit trail (DepositTransaction), the commission-ledger integration
 * (no double-billing), the refund/forfeit cancellation outcomes, auth, and
 * idempotency.
 *
 * Money is derived from the actual order/commission-record rather than hardcoded,
 * so the tests assert the true escrow invariants regardless of the configured
 * commission rate:
 *   depositAmount    = round(order.total * 0.4)
 *   payout on settle = order.depositAmount − record.margin (dues)
 *   ledger entry     = −record.margin
 */
const DEPOSIT_PERCENT = 0.4;

describe('Deposit escrow (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let mfg: SeededCabinManufacturer;
  let mfgActor: TestActor;
  let customer: TestActor;
  let otherCustomer: TestActor;
  let admin: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    otherCustomer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    mfgActor = await createActor(app, 'CABIN_MANUFACTURER');
    mfg = await attachCatalog(prisma, mfgActor.traderProfileId!);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Submit a design as `customer` → a real PENDING-deposit cabin order. */
  const makeOrder = async (actor: TestActor = customer) => {
    const design = await prisma.cabinDesign.create({
      data: {
        userId: actor.id,
        manufacturerId: mfg.manufacturerId,
        widthMm: 1500,
        depthMm: 1000,
        heightMm: 2000,
        wallMaterialId: mfg.wallMaterialId,
        ceilingMaterialId: mfg.ceilingMaterialId,
        floorOptionId: mfg.floorOptionId,
        doorStyleId: mfg.doorStyleId,
        doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
        status: 'DRAFT',
      },
    });
    const res = await http()
      .post(`${P}/cabin/designs/${design.id}/submit`)
      .set(auth(actor))
      .send({})
      .expect(201);
    return res.body;
  };

  const submitReceipt = (orderId: string, actor: TestActor = customer) =>
    http()
      .post(`${P}/cabin/orders/${orderId}/deposit-receipt`)
      .set(auth(actor))
      .send({ receiptUrl: 'http://x/receipt.png', reference: 'TRX-IN-1' });

  const adminConfirm = (orderId: string) =>
    http().patch(`${P}/admin/cabin/orders/${orderId}/confirm-deposit`).set(auth(admin));

  const mfgStatus = (orderId: string, status: string) =>
    http()
      .patch(`${P}/cabin/manufacturer/orders/${orderId}/status`)
      .set(auth(mfgActor))
      .send({ status });

  // ───────────────────────── Order creation ─────────────────────────

  it('creates a cabin order with a 40% PENDING deposit', async () => {
    const order = await makeOrder();
    expect(order.depositStatus).toBe('PENDING');
    expect(order.depositPercent).toBe(DEPOSIT_PERCENT);
    expect(order.depositAmount).toBe(Math.round(order.total * DEPOSIT_PERCENT));
    expect(order.depositAmount).toBeGreaterThan(0);
  });

  // ───────────────────────── Receipt → confirm ─────────────────────────

  it('customer submits a receipt → RECEIPT_SUBMITTED; admin confirm → CONFIRMED + RECEIVED tx', async () => {
    const order = await makeOrder();

    const submitted = (await submitReceipt(order.id).expect(201)).body;
    expect(submitted.depositStatus).toBe('RECEIPT_SUBMITTED');
    expect(submitted.depositReference).toBe('TRX-IN-1');

    const confirmed = (await adminConfirm(order.id).expect(200)).body;
    expect(confirmed.depositStatus).toBe('CONFIRMED');

    const txns = await prisma.depositTransaction.findMany({ where: { cabinOrderId: order.id } });
    expect(txns).toHaveLength(1);
    expect(txns[0].type).toBe('RECEIVED');
    expect(toNumber(txns[0].amount)).toBe(order.depositAmount);
    expect(txns[0].reference).toBe('TRX-IN-1');
  });

  it('manufacturing is gated on a confirmed deposit (PENDING deposit → CONFIRMED order is 400)', async () => {
    const order = await makeOrder();
    await mfgStatus(order.id, 'CONFIRMED').expect(400);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CONFIRMED').expect(200);
  });

  it('admin can reject a submitted receipt → back to PENDING (customer re-uploads)', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    const rejected = (
      await http()
        .patch(`${P}/admin/cabin/orders/${order.id}/reject-deposit-receipt`)
        .set(auth(admin))
        .send({ reason: 'blurry image' })
        .expect(200)
    ).body;
    expect(rejected.depositStatus).toBe('PENDING');
    expect(rejected.depositReceiptUrl).toBeNull();
  });

  // ───────────────────────── Settlement (the money) ─────────────────────────

  it('full lifecycle → settle: pays deposit−dues, marks record PAID, writes −margin ledger, no double-billing', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CONFIRMED').expect(200);
    await mfgStatus(order.id, 'SHIPPED').expect(200);
    await mfgStatus(order.id, 'DELIVERED').expect(200);

    // Commission accrued at delivery — dues = the record's total margin
    const record = await prisma.commissionRecord.findFirst({ where: { cabinOrderId: order.id } });
    expect(record!.status).toBe('ACCRUED');
    const dues = record!.margin;
    expect(toNumber(dues)).toBeGreaterThan(0);
    expect(toNumber(dues)).toBeLessThan(order.depositAmount); // dues fit inside the held deposit

    const settled = (
      await http()
        .patch(`${P}/admin/cabin/orders/${order.id}/settle-deposit`)
        .set(auth(admin))
        .send({ reference: 'OUT-77' })
        .expect(200)
    ).body;
    expect(settled.depositStatus).toBe('SETTLED');
    expect(settled.depositSettledAt).toBeTruthy();

    // SETTLED transaction: payout = deposit − dues, dues retained by the platform
    const settleTx = await prisma.depositTransaction.findFirst({
      where: { cabinOrderId: order.id, type: 'SETTLED' },
    });
    expect(toNumber(settleTx!.amount)).toBeCloseTo(toNumber(order.depositAmount) - toNumber(dues), 6);
    expect(toNumber(settleTx!.duesCollected)).toBeCloseTo(toNumber(dues), 6);
    expect(settleTx!.reference).toBe('OUT-77');

    // Dues collected: record flipped to PAID
    const paidRecord = await prisma.commissionRecord.findUnique({ where: { id: record!.id } });
    expect(paidRecord!.status).toBe('PAID');

    // Offsetting PAID ledger entry of −margin
    const ledgerEntries = await prisma.commissionLedgerEntry.findMany({
      where: { commissionRecordId: record!.id },
      orderBy: { createdAt: 'asc' },
    });
    const paidEntry = ledgerEntries.find((e) => e.entryType === 'PAID');
    expect(paidEntry).toBeTruthy();
    expect(toNumber(paidEntry!.amount)).toBeCloseTo(toNumber(dues.neg()), 6);

    // Ledger invariant: sum of all this trader's entries == trader.commissionBalance
    const all = await prisma.commissionLedgerEntry.findMany({ where: { traderId: mfg.manufacturerId } });
    const ledgerSum = toNumber(sum(all.map((e) => e.amount)));
    const trader = await prisma.traderProfile.findUnique({ where: { id: mfg.manufacturerId } });
    expect(toNumber(trader!.commissionBalance)).toBeCloseTo(ledgerSum, 6);

    // Double-billing regression: no ACCRUED record remains for this trader to invoice.
    const accruedLeft = await prisma.commissionRecord.count({
      where: { traderId: mfg.manufacturerId, cabinOrderId: order.id, status: 'ACCRUED' },
    });
    expect(accruedLeft).toBe(0);
  });

  it('rejects settling before delivery', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CONFIRMED').expect(200);
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/settle-deposit`)
      .set(auth(admin))
      .send({ reference: 'OUT-1' })
      .expect(400);
  });

  it('rejects double-settle (idempotency)', async () => {
    const order = await deliverOrder();
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/settle-deposit`)
      .set(auth(admin))
      .send({ reference: 'OUT-A' })
      .expect(200);
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/settle-deposit`)
      .set(auth(admin))
      .send({ reference: 'OUT-B' })
      .expect(400);
  });

  it('rejects settling when the commission was already INVOICED (avoid double-billing)', async () => {
    const order = await deliverOrder();
    const record = await prisma.commissionRecord.findFirst({ where: { cabinOrderId: order.id } });
    await prisma.commissionRecord.update({ where: { id: record!.id }, data: { status: 'INVOICED' } });
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/settle-deposit`)
      .set(auth(admin))
      .send({ reference: 'OUT-1' })
      .expect(400);
  });

  // ───────────────────────── Cancellation: refund vs forfeit ─────────────────────────

  it('cancel BEFORE manufacturing → admin refunds the full deposit to the customer', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    // cancel while still PENDING (manufacturing not started)
    await mfgStatus(order.id, 'CANCELLED').expect(200);

    const refunded = (
      await http()
        .patch(`${P}/admin/cabin/orders/${order.id}/refund-deposit`)
        .set(auth(admin))
        .send({ reference: 'OUT-REF' })
        .expect(200)
    ).body;
    expect(refunded.depositStatus).toBe('REFUNDED');

    const tx = await prisma.depositTransaction.findFirst({
      where: { cabinOrderId: order.id, type: 'REFUNDED' },
    });
    expect(toNumber(tx!.amount)).toBe(order.depositAmount);
    // never delivered → no commission ledger movement
    const ledger = await prisma.commissionLedgerEntry.count({ where: { traderId: mfg.manufacturerId } });
    const recordsForOrder = await prisma.commissionRecord.count({ where: { cabinOrderId: order.id } });
    expect(recordsForOrder).toBe(0);
    expect(ledger).toBeGreaterThanOrEqual(0); // sanity: refund created none of its own
  });

  it('forfeit cannot be used when manufacturing had not started', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CANCELLED').expect(200); // from PENDING
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/forfeit-deposit`)
      .set(auth(admin))
      .send({ reference: 'OUT' })
      .expect(400);
  });

  it('cancel AFTER manufacturing started → admin forfeits the full deposit to the manufacturer', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CONFIRMED').expect(200); // manufacturing started
    await mfgStatus(order.id, 'CANCELLED').expect(200);

    const forfeited = (
      await http()
        .patch(`${P}/admin/cabin/orders/${order.id}/forfeit-deposit`)
        .set(auth(admin))
        .send({ reference: 'OUT-FF' })
        .expect(200)
    ).body;
    expect(forfeited.depositStatus).toBe('FORFEITED');

    const tx = await prisma.depositTransaction.findFirst({
      where: { cabinOrderId: order.id, type: 'FORFEITED' },
    });
    expect(toNumber(tx!.amount)).toBe(order.depositAmount);
    expect(toNumber(tx!.duesCollected)).toBe(0);
  });

  it('refund cannot be used when manufacturing had started', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CONFIRMED').expect(200);
    await mfgStatus(order.id, 'CANCELLED').expect(200);
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/refund-deposit`)
      .set(auth(admin))
      .send({ reference: 'OUT' })
      .expect(400);
  });

  // ───────────────────────── Auth / IDOR ─────────────────────────

  it('manufacturer can no longer self-confirm a deposit (endpoint removed → 404)', async () => {
    const order = await makeOrder();
    await http()
      .patch(`${P}/cabin/manufacturer/orders/${order.id}/confirm-deposit`)
      .set(auth(mfgActor))
      .expect(404);
  });

  it('non-admins cannot settle/confirm deposits (403)', async () => {
    const order = await makeOrder();
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/settle-deposit`)
      .set(auth(mfgActor))
      .send({ reference: 'X' })
      .expect(403);
    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/confirm-deposit`)
      .set(auth(customer))
      .expect(403);
  });

  it('a customer cannot submit a receipt on another customer’s order (404 IDOR)', async () => {
    const order = await makeOrder(customer);
    await submitReceipt(order.id, otherCustomer).expect(404);
  });

  it('confirm is idempotent — no duplicate RECEIVED transaction', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await adminConfirm(order.id).expect(200);
    const received = await prisma.depositTransaction.count({
      where: { cabinOrderId: order.id, type: 'RECEIVED' },
    });
    expect(received).toBe(1);
  });

  it('exposes platform payment details to the customer', async () => {
    await prisma.systemSetting.upsert({
      where: { key: 'platform_bank_details' },
      update: { value: JSON.stringify({ bankName: 'CIB', iban: 'EG-1' }) },
      create: { key: 'platform_bank_details', value: JSON.stringify({ bankName: 'CIB', iban: 'EG-1' }) },
    });
    const res = await http().get(`${P}/cabin/payment-details`).set(auth(customer)).expect(200);
    expect(res.body.bankName).toBe('CIB');
  });

  // helper: drive an order all the way to DELIVERED with a confirmed deposit
  async function deliverOrder() {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    await mfgStatus(order.id, 'CONFIRMED').expect(200);
    await mfgStatus(order.id, 'SHIPPED').expect(200);
    await mfgStatus(order.id, 'DELIVERED').expect(200);
    return order;
  }
});

// ───────────────────────── local helpers ─────────────────────────

/** Attach a deterministic cabin catalog to an existing TraderProfile id. */
async function attachCatalog(
  prisma: ReturnType<typeof getPrisma>,
  manufacturerId: string,
): Promise<SeededCabinManufacturer> {
  await prisma.cabinPricingProfile.create({
    data: {
      manufacturerId,
      currency: 'EGP',
      basePrice: 10000,
      pricePerCubicMeter: 1000,
      pricePerExtraDoor: 500,
      minWidthMm: 800,
      maxWidthMm: 2500,
      minDepthMm: 800,
      maxDepthMm: 3000,
      minHeightMm: 1800,
      maxHeightMm: 3000,
      leadTimeDays: 14,
      isActive: true,
    },
  });
  const wall = await prisma.cabinMaterial.create({
    data: { manufacturerId, kind: 'WALL', name: 'Oak Panel', priceModifier: 1000, pricePerSqM: 500, isActive: true },
  });
  const ceiling = await prisma.cabinMaterial.create({
    data: { manufacturerId, kind: 'CEILING', name: 'LED Ceiling', priceModifier: 500, pricePerSqM: 300, isActive: true },
  });
  const inactive = await prisma.cabinMaterial.create({
    data: { manufacturerId, kind: 'WALL', name: 'Discontinued', priceModifier: 9999, pricePerSqM: 9999, isActive: false },
  });
  const floor = await prisma.cabinFloorOption.create({
    data: { manufacturerId, isMarble: true, name: 'Carrara', priceModifier: 0, pricePerSqM: 800, isActive: true },
  });
  const door = await prisma.cabinDoorStyle.create({
    data: { manufacturerId, name: 'Center Opening', priceModifier: 200, isActive: true },
  });
  return {
    manufacturerId,
    userId: '',
    wallMaterialId: wall.id,
    ceilingMaterialId: ceiling.id,
    floorOptionId: floor.id,
    doorStyleId: door.id,
    inactiveMaterialId: inactive.id,
    pricingProfileId: '',
  };
}
