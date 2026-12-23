import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { createSection } from '../helpers/fixtures';
import { MaintenanceService } from '../../src/maintenance/maintenance.service';

const P = '/api/v1';

describe('Maintenance subscriptions (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let alice: TestActor;
  let bob: TestActor;
  let sectionId: string;
  let subId: string;
  const http = () => request(app.getHttpServer());

  /** Drives a MAINTENANCE_CONTRACT request through the real flow up to the quote. */
  async function quotedContract(customer: TestActor, quote: Record<string, unknown>) {
    const created = await http().post(`${P}/service-requests`).set(auth(customer)).send({
      type: 'MAINTENANCE_CONTRACT',
      buildingType: 'RESIDENTIAL',
      floors: 6,
      sectionId,
      city: 'مدينة نصر',
      street: '12 شارع مكرم عبيد',
      contactName: 'أحمد علي',
      contactPhone: '01012345678',
    });
    expect(created.status).toBe(201);
    const id = created.body.id;
    await http().post(`${P}/service-requests/${id}/receipt`).set(auth(customer)).send({ receiptUrl: await uploadReceipt(app, customer) });
    await http().patch(`${P}/admin/service-requests/${id}/confirm-payment`).set(auth(admin));
    await http()
      .patch(`${P}/admin/service-requests/${id}/schedule`)
      .set(auth(admin))
      .send({ scheduledAt: new Date(Date.now() + 86400000).toISOString(), engineerName: 'م. كريم' });
    await http().patch(`${P}/admin/service-requests/${id}/report`).set(auth(admin)).send({ findings: 'الماكينة سليمة وتحتاج صيانة دورية.' });
    const q = await http()
      .put(`${P}/admin/service-requests/${id}/quote`)
      .set(auth(admin))
      .send({ validUntil: new Date(Date.now() + 7 * 86400000).toISOString(), ...quote });
    expect(q.status).toBe(200);
    return id as string;
  }

  // Contracts are built through the managed booking, which is paused by default
  // (owner decision 2026-12-06); existing contracts keep working, so the suite turns it on.
  const prevManaged = process.env.MANAGED_SERVICES_ENABLED;
  beforeAll(async () => {
    process.env.MANAGED_SERVICES_ENABLED = 'true';
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    alice = await createActor(app, 'CUSTOMER');
    bob = await createActor(app, 'CUSTOMER');
    const cairo = await createSection(prisma, { name: 'Cairo', nameAr: 'القاهرة' });
    sectionId = cairo.id;
    await prisma.serviceCoverage.create({
      data: { sectionId, type: 'MAINTENANCE_CONTRACT', isEnabled: true, inspectionFee: 750 },
    });
  });

  afterAll(async () => {
    await app.close();
    if (prevManaged === undefined) delete process.env.MANAGED_SERVICES_ENABLED;
    else process.env.MANAGED_SERVICES_ENABLED = prevManaged;
  });

  it('creates the subscription only once the deposit is confirmed', async () => {
    // 12 months × 1,000 + 750 inspection credit ⇒ total 12,000; 25% deposit = 3,000 (3 months).
    const id = await quotedContract(alice, {
      lines: [{ description: 'عقد صيانة شهري', quantity: 12, unitPrice: 1062.5 }],
      depositPercent: 25,
      contractMonths: 12,
      visitsPerMonth: 2,
    });
    await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice)).send({ revision: 1 });
    await http().post(`${P}/service-requests/${id}/deposit-receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) });
    expect(await prisma.maintenanceSubscription.count()).toBe(0);

    expect((await http().patch(`${P}/admin/service-requests/${id}/confirm-deposit`).set(auth(admin))).body.status).toBe('IN_PROGRESS');
    const sub = await prisma.maintenanceSubscription.findUnique({
      where: { serviceRequestId: id },
      include: { invoices: true, visits: true },
    });
    expect(sub).not.toBeNull();
    subId = sub!.id;
    expect(Number(sub!.contractTotal)).toBe(12000);
    expect(Number(sub!.monthlyPrice)).toBe(1000);
    expect(Number(sub!.upfrontPaid)).toBe(3000);
    expect(sub!.invoices).toHaveLength(1);
    expect(sub!.invoices[0].status).toBe('PAID'); // covered by the deposit
    expect(sub!.visits).toHaveLength(2);

    // Creation is idempotent.
    await app.get(MaintenanceService).createFromServiceRequest(id);
    expect(await prisma.maintenanceSubscription.count()).toBe(1);
  });

  it('shows the customer their contract and 404s it for anyone else', async () => {
    const mine = await http().get(`${P}/maintenance`).set(auth(alice));
    expect(mine.status).toBe(200);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].invoices[0]).not.toHaveProperty('paidConfirmedById');

    expect((await http().get(`${P}/maintenance`).set(auth(bob))).body).toHaveLength(0);
    expect((await http().get(`${P}/maintenance/${subId}`).set(auth(bob))).status).toBe(404);
    expect((await http().post(`${P}/maintenance/${subId}/renewal-request`).set(auth(bob))).status).toBe(404);
    expect((await http().get(`${P}/maintenance`)).status).toBe(401);
    expect((await http().get(`${P}/admin/maintenance`).set(auth(alice))).status).toBe(403);
  });

  it('bills later months by the daily sweep, idempotently, and runs the receipt loop', async () => {
    const svc = app.get(MaintenanceService);
    // Jump to 7 days before period 4 (months 1-3 are covered by the deposit).
    const sub = await prisma.maintenanceSubscription.findUniqueOrThrow({ where: { id: subId } });
    const s0 = sub.startDate;
    const when = new Date(Date.UTC(s0.getUTCFullYear(), s0.getUTCMonth() + 3, s0.getUTCDate() - 3, 10));
    await svc.runDaily(when);
    await svc.runDaily(when); // second run must be a no-op
    const invoices = await prisma.maintenanceInvoice.findMany({ where: { subscriptionId: subId }, orderBy: { periodIndex: 'asc' } });
    expect(invoices.map((i) => i.periodIndex)).toEqual([1, 2, 3, 4]);
    expect(invoices.slice(0, 3).every((i) => i.status === 'PAID')).toBe(true);
    const due = invoices[3];
    expect(due.status).toBe('UNPAID');
    expect(Number(due.amountDue)).toBe(1000);

    // Bob can't pay Alice's invoice.
    expect((await http().post(`${P}/maintenance/${subId}/invoices/${due.id}/receipt`).set(auth(bob)).send({ receiptUrl: await uploadReceipt(app, bob) })).status).toBe(404);
    // An arbitrary URL is refused (same rule as every receipt).
    expect((await http().post(`${P}/maintenance/${subId}/invoices/${due.id}/receipt`).set(auth(alice)).send({ receiptUrl: 'https://evil.example/x.png' })).status).toBe(400);

    const sent = await http().post(`${P}/maintenance/${subId}/invoices/${due.id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice), reference: 'TRX-9' });
    expect(sent.status).toBe(201);
    expect((await http().get(`${P}/admin/maintenance/action-count`).set(auth(admin))).body.count).toBe(1);

    const rejected = await http().patch(`${P}/admin/maintenance/${subId}/invoices/${due.id}/reject`).set(auth(admin)).send({ reason: 'الإيصال مش واضح' });
    expect(rejected.body.invoices.find((i: any) => i.id === due.id).status).toBe('UNPAID');
    await http().post(`${P}/maintenance/${subId}/invoices/${due.id}/receipt`).set(auth(alice)).send({ receiptUrl: await uploadReceipt(app, alice) });
    const confirmed = await http().patch(`${P}/admin/maintenance/${subId}/invoices/${due.id}/confirm`).set(auth(admin));
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.invoices.find((i: any) => i.id === due.id).status).toBe('PAID');

    // The invoice receipt is readable by its customer and by staff only.
    const receiptPath = new URL(
      (await prisma.maintenanceInvoice.findUniqueOrThrow({ where: { id: due.id } })).receiptUrl!,
    ).pathname;
    await http().get(receiptPath).set(auth(alice)).expect(200);
    await http().get(receiptPath).set(auth(bob)).expect(404);
    await http().get(receiptPath).set(auth(admin)).expect(200);
  });

  it('lets the admin complete a visit with a report the customer can read', async () => {
    const detail = await http().get(`${P}/admin/maintenance/${subId}`).set(auth(admin));
    const visit = detail.body.visits.find((v: any) => v.status === 'SCHEDULED');
    const done = await http()
      .patch(`${P}/admin/maintenance/${subId}/visits/${visit.id}/complete`)
      .set(auth(admin))
      .send({ report: 'تم تزييت الكابلات وضبط الفرامل.', technicianName: 'فني مونترا', photoUrls: ['/uploads/images/a.jpg'] });
    expect(done.status).toBe(200);
    const mine = await http().get(`${P}/maintenance/${subId}`).set(auth(alice));
    const v = mine.body.visits.find((x: any) => x.id === visit.id);
    expect(v).toMatchObject({ status: 'DONE', report: 'تم تزييت الكابلات وضبط الفرامل.', technicianName: 'فني مونترا' });
  });

  it('records a renewal request and lets the admin pause, resume and cancel', async () => {
    const renewed = await http().post(`${P}/maintenance/${subId}/renewal-request`).set(auth(alice));
    expect(renewed.body.autoRenew).toBe(true);

    expect((await http().patch(`${P}/admin/maintenance/${subId}/resume`).set(auth(admin))).status).toBe(400);
    expect((await http().patch(`${P}/admin/maintenance/${subId}/pause`).set(auth(admin))).body.status).toBe('PAUSED');
    expect((await http().patch(`${P}/admin/maintenance/${subId}/resume`).set(auth(admin))).body.status).toBe('ACTIVE');
    const filtered = await http().get(`${P}/admin/maintenance?status=ACTIVE`).set(auth(admin));
    expect(filtered.body.total).toBe(1);

    // A receipt the customer submitted and nobody reviewed yet.
    const pending = await prisma.maintenanceInvoice.create({
      data: {
        subscriptionId: subId,
        periodIndex: 99,
        periodStart: new Date(Date.now() + 40 * 86400000),
        periodEnd: new Date(Date.now() + 70 * 86400000),
        amount: 1000,
        amountDue: 1000,
        dueDate: new Date(Date.now() + 40 * 86400000),
        status: 'RECEIPT_SUBMITTED',
        receiptUrl: '/api/v1/files/receipts/1700000000999-abcdef.png',
      },
    });

    const cancelled = await http().patch(`${P}/admin/maintenance/${subId}/cancel`).set(auth(admin)).send({ reason: 'العميل باع العمارة' });
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(cancelled.body.visits.some((v: any) => v.status === 'SCHEDULED')).toBe(false);
    expect(cancelled.body.invoices.some((i: any) => i.status === 'UNPAID')).toBe(false);
    // Cancelling no longer voids a receipt nobody reviewed: finance can still
    // confirm or reject it.
    expect(cancelled.body.invoices.find((i: any) => i.id === pending.id).status).toBe('RECEIPT_SUBMITTED');

    // ...and the money left behind is a finance review, not silence.
    const review = await prisma.financialDisposition.findUniqueOrThrow({
      where: { entityType_entityId: { entityType: 'MaintenanceSubscription', entityId: subId } },
    });
    expect(review).toMatchObject({ status: 'AWAITING_REVIEW', pendingReceipts: 1, customerId: alice.id, openedById: admin.id });
    expect(Number(review.heldAmount)).toBeGreaterThan(0);

    const queue = await http().get(`${P}/admin/financial-dispositions`).set(auth(admin)).expect(200);
    expect(queue.body.map((r: any) => r.id)).toContain(review.id);
    await http().get(`${P}/admin/financial-dispositions`).set(auth(alice)).expect(403);
    // A refund decision needs an amount and a note, and cannot exceed what was held
    // when no receipt is pending… here one is, so finance checks the bank.
    await http().patch(`${P}/admin/financial-dispositions/${review.id}/decide`).set(auth(admin)).send({ decision: 'REFUND_DUE', note: 'x' }).expect(400);
    const decided = await http()
      .patch(`${P}/admin/financial-dispositions/${review.id}/decide`)
      .set(auth(admin))
      .send({ decision: 'REFUND_DUE', refundAmount: 2000, note: 'شهرين مدفوعين مقدمًا لم تُقدَّم خدمتهم' })
      .expect(200);
    expect(decided.body).toMatchObject({ status: 'REFUND_DUE', decidedById: admin.id });
    expect(Number(decided.body.refundAmount)).toBe(2000);
    // Decided once: a second decision is refused.
    await http().patch(`${P}/admin/financial-dispositions/${review.id}/decide`).set(auth(admin)).send({ decision: 'RETAINED', note: 'changed my mind' }).expect(400);
    const done = await http().patch(`${P}/admin/financial-dispositions/${review.id}/complete`).set(auth(admin)).send({ reference: 'INSTAPAY-777' }).expect(200);
    expect(done.body).toMatchObject({ status: 'REFUNDED', refundReference: 'INSTAPAY-777', completedById: admin.id });
  });

  it('starts a fully prepaid contract straight from a zero-deposit acceptance, then expires it', async () => {
    // 3,750 − 750 inspection credit = 3,000 over 3 months; 0% deposit ⇒ nothing upfront.
    const id = await quotedContract(alice, {
      lines: [{ description: 'عقد صيانة', quantity: 1, unitPrice: 3750 }],
      depositPercent: 0,
      contractMonths: 3,
    });
    const accepted = await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice)).send({ revision: 1 });
    expect(accepted.body.status).toBe('IN_PROGRESS');
    const sub = await prisma.maintenanceSubscription.findUniqueOrThrow({ where: { serviceRequestId: id }, include: { invoices: true } });
    expect(Number(sub.monthlyPrice)).toBe(1000);
    expect(sub.invoices[0].status).toBe('UNPAID'); // nothing paid upfront → month 1 is billed
    expect(Number(sub.invoices[0].amountDue)).toBe(1000);

    const svc = app.get(MaintenanceService);
    // Renewal reminder once, 14 days before the end.
    const nearEnd = new Date(sub.endDate.getTime() - 10 * 86400000 + 12 * 3600000);
    await svc.runDaily(nearEnd);
    await svc.runDaily(nearEnd);
    const reminded = await prisma.maintenanceSubscription.findUniqueOrThrow({ where: { id: sub.id } });
    expect(reminded.renewalReminderSentAt).not.toBeNull();
    const reminders = await prisma.notification.count({ where: { userId: alice.id, title: 'اقترب انتهاء عقد الصيانة' } });
    expect(reminders).toBe(1);

    await svc.runDaily(new Date(sub.endDate.getTime() + 2 * 86400000));
    expect((await prisma.maintenanceSubscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('EXPIRED');
    expect(await prisma.maintenanceInvoice.count({ where: { subscriptionId: sub.id } })).toBe(3);
  });
});
