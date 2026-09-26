import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createSection } from '../helpers/fixtures';

const P = '/api/v1';
const RECEIPT = 'https://api.montralift.com/api/v1/files/receipts/1700000000200-beef01.png';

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

  beforeAll(async () => {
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
    expect((await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT })).body.status).toBe('RECEIPT_SUBMITTED');
    const rejected = await http().patch(`${P}/admin/service-requests/${id}/reject-receipt`).set(auth(admin)).send({ reason: 'الصورة مش واضحة' });
    expect(rejected.body.status).toBe('PENDING_PAYMENT');
    expect(rejected.body.receiptRejectedReason).toBe('الصورة مش واضحة');
    const resubmitted = await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT, reference: 'TRX-1' });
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
    expect((await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(bob))).status).toBe(404);

    const accepted = await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice));
    expect(accepted.body).toMatchObject({ status: 'ACCEPTED', depositStatus: 'PENDING' });
    expect((await http().post(`${P}/service-requests/${id}/deposit-receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT })).body.depositStatus).toBe('RECEIPT_SUBMITTED');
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
    const res = await http().post(`${P}/service-requests/${body.id}/quote/accept`).set(auth(alice));
    expect(res.status).toBe(400);
  });

  it('keeps admin routes admin-only', async () => {
    expect((await http().get(`${P}/admin/service-requests`).set(auth(alice))).status).toBe(403);
  });

  it('customer can cancel before payment is confirmed, but not after', async () => {
    const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking());
    expect((await http().post(`${P}/service-requests/${body.id}/cancel`).set(auth(alice))).body.status).toBe('CANCELLED');
    const second = (await http().post(`${P}/service-requests`).set(auth(alice)).send(booking())).body;
    await http().post(`${P}/service-requests/${second.id}/receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT });
    await http().patch(`${P}/admin/service-requests/${second.id}/confirm-payment`).set(auth(admin));
    expect((await http().post(`${P}/service-requests/${second.id}/cancel`).set(auth(alice))).status).toBe(400);
  });
});
