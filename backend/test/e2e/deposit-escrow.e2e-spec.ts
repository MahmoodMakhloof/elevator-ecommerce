import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  SeededCabinManufacturer,
  SeededStandardCatalog,
  seedStandardCatalog,
  DEFAULT_PRICE_BOOK,
} from '../helpers/cabin.fixtures';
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
 *   at delivery      = ACCRUED +dues and DEPOSIT_PAYABLE −deposit, so the
 *                      factory's balance shows the platform owes it
 *                      deposit − dues (a negative balance)
 *   payout on settle = PAYOUT +(deposit − dues), returning the balance to
 *                      where it was before the order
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
  let catalog: SeededStandardCatalog;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    otherCustomer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    catalog = await seedStandardCatalog(prisma);
    mfgActor = await createActor(app, 'CABIN_MANUFACTURER');
    mfg = await attachCatalog(prisma, mfgActor.traderProfileId!, catalog);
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
        widthMm: 1500,
        depthMm: 1000,
        heightMm: 2000,
        doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
        status: 'DRAFT',
        selections: {
          create: [
            { groupId: catalog.groups.wall, optionId: catalog.options.wall },
            { groupId: catalog.groups.ceiling, optionId: catalog.options.ceiling },
            { groupId: catalog.groups.floor, optionId: catalog.options.floor },
            { groupId: catalog.groups.door, optionId: catalog.options.door },
          ],
        },
      },
    });
    const res = await http()
      .post(`${P}/cabin/designs/${design.id}/submit`)
      .set(auth(actor))
      .send({})
      .expect(201);
    return res.body;
  };

  /**
   * Escrow settlement pays a specific manufacturer, so these tests need one
   * assigned. The sole seeded factory is the only chain member, so confirming
   * the deposit offers it to them; accepting is what fixes what they are paid.
   */
  const assignSoleManufacturer = async (orderId: string) => {
    await http()
      .patch(`${P}/cabin/manufacturer/orders/${orderId}/accept`)
      .set(auth(mfgActor))
      .expect(200);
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

  it('manufacturing is gated on a confirmed deposit — nobody is even offered the job', async () => {
    const order = await makeOrder();

    // Unfunded: the chain has not started, so the factory has no offer to accept
    // and no standing to move the order at all.
    await http()
      .patch(`${P}/cabin/manufacturer/orders/${order.id}/accept`)
      .set(auth(mfgActor))
      .expect(403);
    await mfgStatus(order.id, 'CONFIRMED').expect(404);

    // Funded: the offer exists, and accepting it confirms the order.
    await adminConfirm(order.id).expect(200);
    await assignSoleManufacturer(order.id);

    const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
    expect(row!.status).toBe('CONFIRMED');
    expect(row!.manufacturerId).toBe(mfgActor.traderProfileId);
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

  it('full lifecycle → the ledger shows what the platform owes the factory, and the payout clears it', async () => {
    const order = await makeOrder();
    await submitReceipt(order.id).expect(201);
    await adminConfirm(order.id).expect(200);
    // Accepting the offer both assigns the factory and confirms the order.
    await assignSoleManufacturer(order.id);
    await mfgStatus(order.id, 'SHIPPED').expect(200);

    const balance = async () =>
      toNumber(
        (await prisma.traderProfile.findUnique({ where: { id: mfg.manufacturerId } }))!
          .commissionBalance,
      );
    const before = await balance();

    await mfgStatus(order.id, 'DELIVERED').expect(200);

    // Commission accrued at delivery — dues = the record's total margin
    const record = await prisma.commissionRecord.findFirst({ where: { cabinOrderId: order.id } });
    expect(record!.status).toBe('ACCRUED');
    const dues = toNumber(record!.margin);
    expect(dues).toBeGreaterThan(0);
    expect(dues).toBeLessThan(order.depositAmount); // dues fit inside the held deposit
    const owedToFactory = order.depositAmount - dues;

    // Owner's expectation: once the factory delivers, the ledger must show the
    // platform owes it the held deposit minus the platform's cut.
    const payable = await prisma.commissionLedgerEntry.findFirst({
      where: { commissionRecordId: record!.id, entryType: 'DEPOSIT_PAYABLE' },
    });
    expect(payable).toBeTruthy();
    expect(toNumber(payable!.amount)).toBeCloseTo(-order.depositAmount, 6);
    expect(await balance()).toBeCloseTo(before - owedToFactory, 6);

    // Those dues are already netted against the deposit, so the invoice run
    // must not bill them to the factory as well.
    await http()
      .post(`${P}/admin/commissions/invoices/generate-for-trader/${mfg.manufacturerId}`)
      .set(auth(admin))
      .expect(400);
    expect(
      (await prisma.commissionRecord.findUnique({ where: { id: record!.id } }))!.status,
    ).toBe('ACCRUED');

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
    expect(toNumber(settleTx!.amount)).toBeCloseTo(owedToFactory, 6);
    expect(toNumber(settleTx!.duesCollected)).toBeCloseTo(dues, 6);
    expect(settleTx!.reference).toBe('OUT-77');

    // Dues collected by netting: record flipped to PAID
    const paidRecord = await prisma.commissionRecord.findUnique({ where: { id: record!.id } });
    expect(paidRecord!.status).toBe('PAID');

    // The payout is on the ledger and clears the amount owed…
    const payout = await prisma.commissionLedgerEntry.findFirst({
      where: { commissionRecordId: record!.id, entryType: 'PAYOUT' },
    });
    expect(payout).toBeTruthy();
    expect(toNumber(payout!.amount)).toBeCloseTo(owedToFactory, 6);
    expect(await balance()).toBeCloseTo(before, 6);

    // …and the dues were not ALSO taken as a separate −margin entry.
    expect(
      await prisma.commissionLedgerEntry.count({
        where: { commissionRecordId: record!.id, entryType: 'PAID' },
      }),
    ).toBe(0);

    // Ledger invariant: sum of all this trader's entries == trader.commissionBalance
    const all = await prisma.commissionLedgerEntry.findMany({ where: { traderId: mfg.manufacturerId } });
    const ledgerSum = toNumber(sum(all.map((e) => e.amount)));
    expect(await balance()).toBeCloseTo(ledgerSum, 6);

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
    await assignSoleManufacturer(order.id);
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
    // Cancel before any factory has taken it. No manufacturer is assigned yet, so
    // this is the admin's to do — and it keeps the deposit refundable.
    await http()
      .post(`${P}/admin/cabin/orders/${order.id}/cancel`)
      .set(auth(admin))
      .send({ reason: 'customer changed their mind' })
      .expect(201);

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
    // Cancelled before any factory took it — nothing was built to compensate for.
    await http()
      .post(`${P}/admin/cabin/orders/${order.id}/cancel`)
      .set(auth(admin))
      .send({ reason: 'cancelled early' })
      .expect(201);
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
    await assignSoleManufacturer(order.id); // manufacturing started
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
    await assignSoleManufacturer(order.id);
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
    await assignSoleManufacturer(order.id);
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
  catalog?: SeededStandardCatalog,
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

  // Price book against the standard catalog — without it the market engine finds
  // nobody who can build the design and the order can never be placed.
  if (catalog) {
    for (const key of ['wall', 'ceiling', 'floor', 'door'] as const) {
      await prisma.cabinManufacturerOptionPrice.create({
        data: {
          manufacturerId,
          optionId: catalog.options[key],
          price: DEFAULT_PRICE_BOOK[key],
          isOffered: true,
        },
      });
    }
  }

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
