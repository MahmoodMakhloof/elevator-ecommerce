import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { createSection } from '../helpers/fixtures';

const P = '/api/v1';

describe('Service requests (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let alice: TestActor;
  let bob: TestActor;
  let cairo: { id: string; name: string; nameAr: string | null };
  let closedGov: { id: string; name: string; nameAr: string | null };
  const http = () => request(app.getHttpServer());

  const booking = () => ({
    type: 'NEW_INSTALLATION',
    buildingType: 'RESIDENTIAL',
    floors: 8,
    stops: 9,
    sectionId: cairo.id,
    city: 'مدينة نصر',
    street: '12 شارع مكرم عبيد',
    contactName: 'أحمد علي',
    contactPhone: '01012345678',
  });

  // New managed bookings are paused by default (owner decision 2026-12-06);
  // this suite drives the full flow, so it turns them on, and checks the pause below.
  const prevManaged = process.env.MANAGED_SERVICES_ENABLED;
  beforeAll(async () => {
    process.env.MANAGED_SERVICES_ENABLED = 'true';
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    alice = await createActor(app, 'CUSTOMER');
    bob = await createActor(app, 'CUSTOMER');
    await prisma.systemSetting.create({
      data: { key: 'services.feeNewInstallation', value: '1800', category: 'services', label: 'fee' },
    });

    cairo = await createSection(prisma, { name: 'Cairo', nameAr: 'القاهرة' });
    closedGov = await createSection(prisma, { name: 'Matruh', nameAr: 'مطروح' });

    // Cairo is served for NEW_INSTALLATION (default fee) and REPAIR (an
    // explicit override, to prove the booking snapshots the governorate's
    // fee, not the settings default). Matruh has an explicitly disabled row.
    await prisma.serviceCoverage.createMany({
      data: [
        { sectionId: cairo.id, type: 'NEW_INSTALLATION', isEnabled: true, inspectionFee: null },
        { sectionId: cairo.id, type: 'REPAIR', isEnabled: true, inspectionFee: 900 },
        { sectionId: closedGov.id, type: 'NEW_INSTALLATION', isEnabled: false, inspectionFee: null },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
    if (prevManaged === undefined) delete process.env.MANAGED_SERVICES_ENABLED;
    else process.env.MANAGED_SERVICES_ENABLED = prevManaged;
  });

  it('answers 410 MANAGED_SERVICE_PAUSED to a new booking while the flag is off (empty = off)', async () => {
    process.env.MANAGED_SERVICES_ENABLED = '';
    try {
      const res = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
      expect(res.status).toBe(410);
      expect(res.body.code).toBe('MANAGED_SERVICE_PAUSED');
      expect(typeof res.body.message).toBe('string');
      expect(await prisma.serviceRequest.count({ where: { customerId: alice.id } })).toBe(0);
    } finally {
      process.env.MANAGED_SERVICES_ENABLED = 'true';
    }
  });

  it('exposes the default fees, min fees and deposit percent publicly without a token', async () => {
    const res = await http().get(`${P}/public/services/config`);
    expect(res.status).toBe(200);
    expect(res.body.fees.NEW_INSTALLATION).toBe(1800);
    expect(res.body.fees.REPAIR).toBe(500);
    expect(res.body.depositPercent).toBe(30);
    // Cairo is the only covered NEW_INSTALLATION row, using the default fee.
    expect(res.body.minFees.NEW_INSTALLATION).toBe(1800);
    // Cairo's REPAIR override (900) is the only — and therefore lowest — fee.
    expect(res.body.minFees.REPAIR).toBe(900);
    // No coverage at all was seeded for these two types.
    expect(res.body.minFees.MAINTENANCE_CONTRACT).toBeNull();
    expect(res.body.minFees.MODERNIZATION).toBeNull();
    // Bank/InstaPay details must never leak anonymously — a scraped clone
    // page could reuse real payment details for phishing.
    expect(res.body.paymentDetails).toBeUndefined();
  });

  it('lists only served governorates for a type, hiding the disabled one, without a token', async () => {
    const res = await http().get(`${P}/public/services/coverage`).query({ type: 'NEW_INSTALLATION' });
    expect(res.status).toBe(200);
    const ids = res.body.map((r: any) => r.sectionId);
    expect(ids).toContain(cairo.id);
    expect(ids).not.toContain(closedGov.id);
    const cairoRow = res.body.find((r: any) => r.sectionId === cairo.id);
    expect(cairoRow.fee).toBe(1800);
  });

  it('rejects booking into a governorate/type combination with no enabled coverage', async () => {
    const res = await http()
      .post(`${P}/service-requests`)
      .set(auth(alice))
      .send({ ...booking(), sectionId: closedGov.id });
    expect(res.status).toBe(400);
  });

  it('keeps payment details behind login', async () => {
    expect((await http().get(`${P}/service-requests/payment-details`)).status).toBe(401);
    expect((await http().get(`${P}/service-requests/payment-details`).set(auth(alice))).status).toBe(200);
  });

  it('requires a login to book', async () => {
    expect((await http().post(`${P}/service-requests`).send(booking())).status).toBe(401);
  });

  it('validates the booking', async () => {
    const res = await http().post(`${P}/service-requests`).set(auth(alice)).send({ ...booking(), floors: 0 });
    expect(res.status).toBe(400);
  });

  it('runs the whole journey: book → pay → schedule → report → quote → accept → deposit → complete', async () => {
    const created = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('PENDING_PAYMENT');
    expect(Number(created.body.inspectionFee)).toBe(1800);
    const id = created.body.id;

    // Receipt, rejected once, then accepted.
    expect((await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) })).body.status).toBe('RECEIPT_SUBMITTED');
    const rejected = await http().patch(`${P}/admin/service-requests/${id}/reject-receipt`).set(auth(admin)).send({ reason: 'الصورة مش واضحة' });
    expect(rejected.body.status).toBe('PENDING_PAYMENT');
    expect(rejected.body.receiptRejectedReason).toBe('الصورة مش واضحة');
    const resubmitted = await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice), reference: 'TRX-1' });
    expect(resubmitted.body.receiptRejectedReason).toBeNull();
    expect((await http().get(`${P}/admin/service-requests/action-count`).set(auth(admin))).body.count).toBe(1);
    expect((await http().patch(`${P}/admin/service-requests/${id}/confirm-payment`).set(auth(admin))).body.status).toBe('PAID');

    const scheduledAt = new Date(Date.now() + 2 * 86400000).toISOString();
    expect((await http().patch(`${P}/admin/service-requests/${id}/schedule`).set(auth(admin)).send({ scheduledAt, engineerName: 'م. كريم' })).body.status).toBe('SCHEDULED');
    expect((await http().patch(`${P}/admin/service-requests/${id}/report`).set(auth(admin)).send({ findings: 'البئر مناسب لماكينة جيرلس 630 كجم.' })).body.status).toBe('INSPECTED');

    const quote = await http().put(`${P}/admin/service-requests/${id}/quote`).set(auth(admin)).send({
      lines: [{ description: 'توريد وتركيب أسانسير كامل', quantity: 1, unitPrice: 400000 }],
      validUntil: new Date(Date.now() + 14 * 86400000).toISOString(),
    });
    expect(quote.status).toBe(200);
    expect(quote.body.status).toBe('QUOTED');
    expect(Number(quote.body.quote.total)).toBe(398200);
    expect(Number(quote.body.quote.depositAmount)).toBe(119460);

    // Alice sees her quote; Bob cannot see or act on it.
    expect((await http().get(`${P}/service-requests/${id}`).set(auth(bob))).status).toBe(404);
    expect((await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(bob)).send({ revision: 1 })).status).toBe(404);

    const accepted = await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice)).send({ revision: 1 });
    expect(accepted.body).toMatchObject({ status: 'ACCEPTED', depositStatus: 'PENDING' });
    expect((await http().post(`${P}/service-requests/${id}/deposit-receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) })).body.depositStatus).toBe('RECEIPT_SUBMITTED');
    // An ACCEPTED request with a deposit receipt waiting has no status of its
    // own — the admin queue's needsAction=true filter must still surface it,
    // the same set the sidebar badge (action-count) already counts.
    const needing = await http().get(`${P}/admin/service-requests?needsAction=true`).set(auth(admin));
    expect(needing.status).toBe(200);
    expect(needing.body.data.map((r: any) => r.id)).toContain(id);
    expect((await http().patch(`${P}/admin/service-requests/${id}/confirm-deposit`).set(auth(admin))).body.status).toBe('IN_PROGRESS');
    expect((await http().patch(`${P}/admin/service-requests/${id}/complete`).set(auth(admin))).body.status).toBe('COMPLETED');

    const notes = await prisma.notification.count({ where: { userId: alice.id, type: 'SERVICE_REQUEST_UPDATED' } });
    expect(notes).toBeGreaterThanOrEqual(6);
  });

  it('lists only the caller\'s own requests, and snapshots the governorate\'s fee override (not the settings default)', async () => {
    const created = await http().post(`${P}/service-requests`).set(auth(bob)).send({ ...booking(), type: 'REPAIR' });
    // Cairo's REPAIR override is 900; the settings default (500) must not leak in.
    expect(Number(created.body.inspectionFee)).toBe(900);
    expect(created.body.governorate).toBe('القاهرة');
    expect(created.body.sectionId).toBe(cairo.id);
    const mine = await http().get(`${P}/service-requests`).set(auth(bob));
    expect(mine.body.every((r: any) => r.customerId === bob.id)).toBe(true);
    expect(mine.body).toHaveLength(1);
  });

  it('refuses an expired quote', async () => {
    const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
    await prisma.serviceRequest.update({ where: { id: body.id }, data: { status: 'QUOTED' } });
    await prisma.serviceQuote.create({
      data: {
        requestId: body.id, lines: [], subtotal: 10, inspectionCredit: 0, total: 10,
        depositPercent: 30, depositAmount: 3, validUntil: new Date(Date.now() - 60000),
      },
    });
    const res = await http().post(`${P}/service-requests/${body.id}/quote/accept`).set(auth(alice)).send({ revision: 1 });
    expect(res.status).toBe(400);
  });

  it('keeps admin routes admin-only', async () => {
    expect((await http().get(`${P}/admin/service-requests`).set(auth(alice))).status).toBe(403);
  });

  it('customer can cancel before payment is confirmed, but not after', async () => {
    const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
    expect((await http().post(`${P}/service-requests/${body.id}/cancel`).set(auth(alice))).body.status).toBe('CANCELLED');
    const second = (await http().post(`${P}/service-requests`).set(auth(alice)).send(booking())).body;
    await http().post(`${P}/service-requests/${second.id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) });
    await http().patch(`${P}/admin/service-requests/${second.id}/confirm-payment`).set(auth(admin));
    expect((await http().post(`${P}/service-requests/${second.id}/cancel`).set(auth(alice))).status).toBe(400);
  });

  describe('money left behind by a cancellation (finance review)', () => {
    const reviewOf = (id: string) =>
      prisma.financialDisposition.findUnique({ where: { entityType_entityId: { entityType: 'ServiceRequest', entityId: id } } });

    it('nothing paid, nothing submitted: no review', async () => {
      const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
      await http().post(`${P}/service-requests/${body.id}/cancel`).set(auth(alice)).expect(201);
      expect(await reviewOf(body.id)).toBeNull();
    });

    it('a customer cancelling over an unreviewed fee receipt opens a review', async () => {
      const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
      await http().post(`${P}/service-requests/${body.id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) }).expect(201);
      await http().post(`${P}/service-requests/${body.id}/cancel`).set(auth(alice)).expect(201);
      expect(await reviewOf(body.id)).toMatchObject({ status: 'AWAITING_REVIEW', pendingReceipts: 1, openedById: alice.id });
    });

    it('an admin cancelling after the fee was confirmed records the held fee, the actor and the reason', async () => {
      const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
      await http().post(`${P}/service-requests/${body.id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) });
      await http().patch(`${P}/admin/service-requests/${body.id}/confirm-payment`).set(auth(admin)).expect(200);
      await http().patch(`${P}/admin/service-requests/${body.id}/cancel`).set(auth(admin)).send({ reason: 'لا يوجد فني متاح' }).expect(200);
      const review = await reviewOf(body.id);
      expect(review).toMatchObject({ status: 'AWAITING_REVIEW', pendingReceipts: 0, openedById: admin.id });
      expect(review!.openedReason).toContain('لا يوجد فني متاح');
      const fee = Number((await prisma.serviceRequest.findUniqueOrThrow({ where: { id: body.id } })).inspectionFee);
      expect(Number(review!.heldAmount)).toBe(fee);
      // No refund rule exists, so nothing is refunded automatically; finance
      // decides. With no pending receipt, the refund is capped at what was held.
      await http()
        .patch(`${P}/admin/financial-dispositions/${review!.id}/decide`)
        .set(auth(admin))
        .send({ decision: 'REFUND_DUE', refundAmount: fee + 1, note: 'too much' })
        .expect(400);
      const retained = await http()
        .patch(`${P}/admin/financial-dispositions/${review!.id}/decide`)
        .set(auth(admin))
        .send({ decision: 'RETAINED', note: 'المعاينة اتعملت قبل الإلغاء' })
        .expect(200);
      expect(retained.body.status).toBe('RETAINED');
      // Retained cases have nothing to complete.
      await http().patch(`${P}/admin/financial-dispositions/${review!.id}/complete`).set(auth(admin)).send({ reference: 'X1' }).expect(400);
    });
  });

  it('a quote revised while the customer was looking cannot be accepted on the old figures', async () => {
    const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
    const id = body.id;
    await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) });
    await http().patch(`${P}/admin/service-requests/${id}/confirm-payment`).set(auth(admin));
    await http()
      .patch(`${P}/admin/service-requests/${id}/schedule`)
      .set(auth(admin))
      .send({ scheduledAt: new Date(Date.now() + 86400000).toISOString(), engineerName: 'م. كريم' });
    await http().patch(`${P}/admin/service-requests/${id}/report`).set(auth(admin)).send({ findings: 'محتاج تغيير كابلات الأسانسير بالكامل.' });
    const publish = (unitPrice: number) =>
      http()
        .put(`${P}/admin/service-requests/${id}/quote`)
        .set(auth(admin))
        .send({ validUntil: new Date(Date.now() + 7 * 86400000).toISOString(), lines: [{ description: 'كابلات', quantity: 1, unitPrice }] })
        .expect(200);
    await publish(5000);
    const seen = (await http().get(`${P}/service-requests/${id}`).set(auth(alice)).expect(200)).body.quote;
    expect(seen.revision).toBe(1);
    await publish(9000); // revised while revision 1 is on the customer's screen

    const stale = await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice)).send({ revision: seen.revision }).expect(409);
    expect(stale.body.code).toBe('QUOTE_CHANGED');
    expect((await prisma.serviceRequest.findUniqueOrThrow({ where: { id } })).status).toBe('QUOTED');
    // Seeing the new terms and accepting them explicitly works.
    await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice)).send({ revision: 2 }).expect(201);
    await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice)).send({}).expect(400);
  });
});
