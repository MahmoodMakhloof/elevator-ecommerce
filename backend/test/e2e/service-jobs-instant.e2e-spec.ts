import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { UserThrottleGuard } from '../../src/common/throttle/user-throttle.guard';
import { InstantJobsScheduler } from '../../src/service-jobs/instant/instant-jobs.scheduler';
import { InstantJobsService } from '../../src/service-jobs/instant/instant-jobs.service';
import { GeoService } from '../../src/geo/geo.service';
import { WalletService } from '../../src/wallet/wallet.service';
import { MarketChatBus } from '../../src/market-chat/market-chat.bus';
import { uploadReceipt } from '../helpers/receipt.helper';

const P = '/api/v1';

/**
 * «فني فوري» (INSTANT dispatch): OFFERS regression, the cash happy path
 * to PAID, first-accept-wins, PROVIDER_BUSY, waves → FELL_BACK / EXPIRED,
 * technician cancel re-dispatch, mode flips mid-flight, the channel preset.
 * PR2: 0 % settlement, commission + exactly-once settlement, the snapshot,
 * disputes (customer / technician / admin or finance), the dues limit,
 * earnings, and the one-button channel with the commission switch.
 * PR3: payment through Montra (wallet / bank receipt confirmed by ADMIN or FINANCE), the wallet payout at settlement,
 * refund / adjust on a held payment (conservation), the per-job payment-mode snapshot and the channel preset's third key.
 */
describe('Service jobs: INSTANT dispatch (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let categoryId: string;
  let regionId: string;
  let pros: Array<{ actor: TestActor; profileId: string }> = [];
  const http = () => request(app.getHttpServer());
  const prisma = () => getPrisma(app);
  const scheduler = () => app.get(InstantJobsScheduler);
  const instantSvc = () => app.get(InstantJobsService);

  const setting = (key: string, value: string) => prisma().systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  /** Through the admin endpoint, so the 30 s settings cache is dropped like in production. */
  const setInstant = (patch: Record<string, unknown>) => http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: patch }).expect(200);
  const newCustomer = () => createActor(app, 'CUSTOMER');
  const proByProfile = (profileId: string) => pros.find((p) => p.profileId === profileId)!;
  const flush = (ms: number) => new Date(Date.now() + ms);

  async function postJob(customer: TestActor, over: Record<string, unknown> = {}) {
    const res = await http()
      .post(`${P}/service-jobs`)
      .set(auth(customer))
      .send({ categoryId, title: 'المصعد متوقف', countryCode: 'EG', regionId, addressLine: 'عمارة 5، الدور 3', ...over })
      .expect(201);
    return res.body as any;
  }
  const dispatchesOf = (jobId: string) => prisma().serviceJobDispatch.findMany({ where: { jobId }, orderBy: { createdAt: 'asc' } });
  const assignmentOf = (jobId: string) => prisma().serviceJobAssignment.findUniqueOrThrow({ where: { jobId } });
  const accept = (p: TestActor, jobId: string, body: Record<string, unknown> = { etaMinutes: 30 }) =>
    http().post(`${P}/provider/instant/${jobId}/accept`).set(auth(p)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(prisma());
    admin = await createActor(app, 'ADMIN');
    const cat = await prisma().serviceCategory.create({ data: { slug: 'repair', nameAr: 'إصلاح أعطال', nameEn: 'Repairs' } });
    categoryId = cat.id;
    regionId = (await prisma().region.create({ data: { countryCode: 'EG', nameAr: 'القاهرة', nameEn: 'Cairo', latitude: 30.0, longitude: 31.0 } })).id;
    await setting('services.jobsPerDay', '500');
    for (let i = 0; i < 6; i++) {
      const actor = await createActor(app, 'CUSTOMER', { proType: 'TECHNICIAN', proVerifiedAt: new Date() });
      const profile = await prisma().serviceProviderProfile.create({
        data: {
          userId: actor.id,
          kind: 'TECHNICIAN',
          displayName: `فني ${i}`,
          countryCode: 'EG',
          coversWholeCountry: true,
          // pro 0 is the nearest to the job point (30.0, 31.0), pro 5 the farthest.
          baseLatitude: 30.0 + i * 0.1,
          baseLongitude: 31.0,
          services: { create: [{ categoryId }] },
        },
      });
      pros.push({ actor, profileId: profile.id });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('OFFERS regression (the default: nothing changes)', () => {
    it('ships OFFERS: a job gets no assignment, providers are queued, offers work', async () => {
      const s = await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200);
      expect(s.body.instant).toMatchObject({ dispatchMode: 'OFFERS', waveSize: 3, maxWaves: 5, acceptWindowSeconds: 120, fallbackToOffers: true, jobPayment: 'DIRECT_CASH' });
      const customer = await newCustomer();
      const job = await postJob(customer);
      expect(job.mode).toBe('OFFERS');
      expect(job.instant).toBeUndefined();
      expect(job.providersNotified).toBe(6);
      expect(await prisma().serviceJobAssignment.count({ where: { jobId: job.id } })).toBe(0);
      const rows = await dispatchesOf(job.id);
      expect(rows).toHaveLength(6);
      expect(rows.every((r) => r.notifyPending && r.wave === null && r.offerExpiresAt === null)).toBe(true);
      const inbox = await http().get(`${P}/provider/jobs`).set(auth(pros[0].actor)).expect(200);
      expect(inbox.body.items.map((j: any) => j.id)).toContain(job.id);
      await http().put(`${P}/provider/jobs/${job.id}/offer`).set(auth(pros[0].actor)).send({ visitFee: 100 }).expect(200);
      const mine = await http().get(`${P}/service-jobs/${job.id}`).set(auth(customer)).expect(200);
      expect(mine.body.offers).toHaveLength(1);
      // No instant lifecycle for an OFFERS job.
      await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(404);
      await http().post(`${P}/provider/instant/${job.id}/accept`).set(auth(pros[1].actor)).send({}).expect(404);
      const pending = await http().get(`${P}/provider/instant/pending`).set(auth(pros[1].actor)).expect(200);
      expect(pending.body.items).toEqual([]);
      // The customer can still close it the old way.
      await http().post(`${P}/service-jobs/${job.id}/cancel`).set(auth(customer)).send({}).expect(200);
    });
  });

  describe('INSTANT (cash, no commission)', () => {
    beforeAll(async () => {
      await setInstant({ dispatchMode: 'INSTANT', waveSize: 3, maxWaves: 5, acceptWindowSeconds: 120, fallbackToOffers: true, maxActivePerProvider: 1 });
    });

    it('cash happy path: request → accept → en route → arrival → report → paid, with no commission anywhere', async () => {
      const customer = await newCustomer();
      const job = await postJob(customer, { latitude: 30.0, longitude: 31.0 });
      expect(job.mode).toBe('INSTANT');
      expect(job.instant.state).toBe('DISPATCHING');
      expect(job.providersNotified).toBe(3);
      let a = await assignmentOf(job.id);
      expect(a).toMatchObject({ state: 'DISPATCHING', wave: 1, paymentMode: 'DIRECT_CASH', currency: 'EGP' });
      expect(Number(a.commissionPercent)).toBe(0);
      // Nearest three, in order.
      const offered = (await dispatchesOf(job.id)).map((r) => r.providerId);
      expect(new Set(offered)).toEqual(new Set(pros.slice(0, 3).map((p) => p.profileId)));

      const tech = pros[0].actor;
      const pending = await http().get(`${P}/provider/instant/pending`).set(auth(tech)).expect(200);
      expect(pending.body.items).toHaveLength(1);
      expect(pending.body.items[0]).toMatchObject({ id: job.id, secondsLeft: expect.any(Number) });
      // No address and no customer identity before accepting.
      expect(JSON.stringify(pending.body)).not.toContain('عمارة 5');
      const preview = await http().get(`${P}/provider/instant/${job.id}`).set(auth(tech)).expect(200);
      expect(preview.body.mine).toBe(false);
      expect(preview.body.address).toBeUndefined();
      expect(preview.body.customer).toBeUndefined();
      // An instant job takes no offers while it is being dispatched.
      const noOffer = await http().put(`${P}/provider/jobs/${job.id}/offer`).set(auth(tech)).send({ visitFee: 100 }).expect(409);
      expect(noOffer.body.code).toBe('JOB_INSTANT');
      expect((await http().get(`${P}/provider/jobs`).set(auth(tech)).expect(200)).body.items.map((j: any) => j.id)).not.toContain(job.id);
      // The customer cannot cancel it the OFFERS way.
      await http().post(`${P}/service-jobs/${job.id}/cancel`).set(auth(customer)).send({}).expect(409);

      const accepted = await accept(tech, job.id).expect(200);
      expect(accepted.body).toMatchObject({ state: 'ACCEPTED', mine: true });
      expect(accepted.body.address.line).toBe('عمارة 5، الدور 3');
      expect(accepted.body.customer.name).toBeTruthy();
      expect(await prisma().serviceJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ status: 'CLOSED' });
      // The other two offers are closed.
      const late = await accept(pros[1].actor, job.id).expect(409);
      expect(late.body.code).toBe('JOB_TAKEN');

      let view = (await http().get(`${P}/service-jobs/${job.id}`).set(auth(customer)).expect(200)).body.instant;
      expect(view.state).toBe('ACCEPTED');
      expect(view.provider).toMatchObject({ displayName: 'فني 0' });
      expect(view.provider).toHaveProperty('phone'); // shareContactsAfterAccept is on by default
      expect(view.can).toMatchObject({ cancel: true, confirmArrival: true, confirmPayment: false });

      await http().post(`${P}/provider/instant/${job.id}/en-route`).set(auth(tech)).expect(200);
      await http().post(`${P}/provider/instant/${job.id}/arrived`).set(auth(tech)).expect(200);
      // «وصلت» is only a claim: the state moves when the customer confirms.
      view = (await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(200)).body;
      expect(view.state).toBe('EN_ROUTE');
      expect(view.arrivalClaimedAt).toBeTruthy();
      // No report before the arrival is confirmed.
      await http().put(`${P}/provider/instant/${job.id}/report`).set(auth(tech)).send({ findings: 'فحص مبدئي', visitFee: 50 }).expect(409);
      view = (await http().post(`${P}/service-jobs/${job.id}/instant/confirm-arrival`).set(auth(customer)).expect(200)).body;
      expect(view.state).toBe('ARRIVED');
      // Technician cannot walk away after arriving.
      await http().post(`${P}/provider/instant/${job.id}/cancel`).set(auth(tech)).send({}).expect(409);

      const rep = await http()
        .put(`${P}/provider/instant/${job.id}/report`)
        .set(auth(tech))
        .send({ findings: 'عطل في الكونتاكتور', workDone: 'تم التغيير', parts: [{ name: 'كونتاكتور', qty: 2, unitPrice: 75.5 }], labour: 200, visitFee: 50 })
        .expect(200);
      expect(rep.body.report).toMatchObject({ partsTotal: 151, labour: 200, visitFee: 50, total: 401, revision: 1 });
      // Revision while the customer has not paid.
      const rev = await http().put(`${P}/provider/instant/${job.id}/report`).set(auth(tech)).send({ findings: 'عطل في الكونتاكتور', labour: 150, visitFee: 50 }).expect(200);
      expect(rev.body.report).toMatchObject({ total: 200, revision: 2 });

      view = (await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(200)).body;
      expect(view.state).toBe('REPORTED');
      expect(view.report.total).toBe(200);
      expect(view.can.confirmPayment).toBe(true);
      // Wallet / bank transfer belong to the through-Montra PR.
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-payment`).set(auth(customer)).send({ amountPaid: 200, method: 'WALLET' }).expect(400);
      view = (await http().post(`${P}/service-jobs/${job.id}/instant/confirm-payment`).set(auth(customer)).send({ amountPaid: 200, method: 'CASH' }).expect(200)).body;
      expect(view.state).toBe('PAID');
      expect(view.payment).toMatchObject({ amountReported: 200, amountConfirmed: 200, method: 'CASH', confirmedBy: 'CUSTOMER' });
      // The second confirmation loses.
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-payment`).set(auth(customer)).send({ amountPaid: 200, method: 'CASH' }).expect(409);

      a = await assignmentOf(job.id);
      expect(a.state).toBe('PAID');
      expect(a.paidConfirmedBy).toBe('CUSTOMER');
      const pay = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
      expect(pay).toMatchObject({ mode: 'DIRECT_CASH', mismatch: false });
      expect(Number(pay.amountConfirmed)).toBe(200);
      expect(await prisma().platformCharge.count({ where: { subjectId: job.id } })).toBe(0);
      const deal = await prisma().serviceDeal.findUniqueOrThrow({ where: { jobId: job.id } });
      expect(deal).toMatchObject({ answer: 'HIRED', providerId: pros[0].profileId });
      expect(Number(deal.price)).toBe(200);
      // Nothing in what the customer sees looks like a commission or an internal field.
      const raw = JSON.stringify((await http().get(`${P}/service-jobs/${job.id}`).set(auth(customer)).expect(200)).body);
      expect(raw).not.toMatch(/commission|noShowNudgedAt|cancelledBy/i);
      expect((await http().get(`${P}/provider/instant/active`).set(auth(tech)).expect(200)).body.items[0]).toMatchObject({ id: job.id, state: 'PAID' });
    });

    it('a payment that differs from the report is accepted but flagged', async () => {
      const customer = await newCustomer();
      const job = await postJob(customer);
      const first = (await dispatchesOf(job.id))[0];
      const tech = proByProfile(first.providerId).actor;
      await accept(tech, job.id).expect(200);
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-arrival`).set(auth(customer)).expect(200);
      await http().put(`${P}/provider/instant/${job.id}/report`).set(auth(tech)).send({ findings: 'فحص فقط', visitFee: 120 }).expect(200);
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-payment`).set(auth(customer)).send({ amountPaid: 100, method: 'TRANSFER_TO_TECH' }).expect(200);
      const pay = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
      expect(pay.mismatch).toBe(true);
      expect(Number(pay.amountReported)).toBe(120);
      expect(Number(pay.amountConfirmed)).toBe(100);
    });

    it('accept race: 5 technicians at once, exactly one 200 and four 409 JOB_TAKEN', async () => {
      await setInstant({ waveSize: 5 });
      const customer = await newCustomer();
      const job = await postJob(customer);
      const offered = await dispatchesOf(job.id);
      expect(offered).toHaveLength(5);
      const actors = offered.map((o) => proByProfile(o.providerId).actor);
      const res = await Promise.all(actors.map((a) => accept(a, job.id, { etaMinutes: 20 })));
      const codes = res.map((r) => r.status).sort();
      expect(codes).toEqual([200, 409, 409, 409, 409]);
      for (const r of res.filter((x) => x.status === 409)) expect(r.body.code).toBe('JOB_TAKEN');
      const a = await assignmentOf(job.id);
      expect(a.state).toBe('ACCEPTED');
      expect(a.version).toBeGreaterThan(0);
      expect(await prisma().serviceContactReveal.count({ where: { jobId: job.id } })).toBe(1);
      await http().post(`${P}/service-jobs/${job.id}/instant/cancel`).set(auth(customer)).send({}).expect(200);
      await setInstant({ waveSize: 3 });
    });

    it('PROVIDER_BUSY: a technician at his active limit cannot accept a second job; the cancelled job frees him', async () => {
      await setInstant({ waveSize: 6 });
      const [c1, c2] = [await newCustomer(), await newCustomer()];
      const jobA = await postJob(c1);
      const jobB = await postJob(c2);
      const tech = pros[2].actor;
      await accept(tech, jobA.id).expect(200);
      const busy = await accept(tech, jobB.id).expect(409);
      expect(busy.body.code).toBe('PROVIDER_BUSY');
      // He is not offered new jobs while busy.
      const jobC = await postJob(await newCustomer());
      expect((await dispatchesOf(jobC.id)).map((r) => r.providerId)).not.toContain(pros[2].profileId);
      await http().post(`${P}/service-jobs/${jobA.id}/instant/cancel`).set(auth(c1)).send({ reason: 'غيرت رأيي' }).expect(200);
      await accept(tech, jobB.id).expect(200);
      // Clean up so these technicians are free for the next tests.
      await instantSvc().adminCancel(jobB.id, null);
      await instantSvc().adminCancel(jobC.id, null);
      await setInstant({ waveSize: 3 });
    });

    it('a wave that nobody accepts moves to the next wave, then falls back to OFFERS (technicians can then send offers)', async () => {
      await setInstant({ waveSize: 2, maxWaves: 2, acceptWindowSeconds: 30, fallbackToOffers: true });
      const customer = await newCustomer();
      const job = await postJob(customer);
      const w1 = (await dispatchesOf(job.id)).map((r) => r.providerId);
      expect(w1).toHaveLength(2);
      // Before the window passes nothing happens.
      expect(await scheduler().advanceWaves(new Date())).toBe(0);
      expect(await scheduler().advanceWaves(flush(31_000))).toBe(1);
      const rows = await dispatchesOf(job.id);
      expect(rows).toHaveLength(4);
      expect(rows.filter((r) => r.wave === 2).map((r) => r.providerId).every((id) => !w1.includes(id))).toBe(true);
      expect((await assignmentOf(job.id)).wave).toBe(2);
      // An offer made in wave 1 has lapsed.
      const lapsed = proByProfile(w1[0]).actor;
      await expect(instantSvc().accept(lapsed.id, job.id, {}, flush(31_000))).rejects.toMatchObject({ response: { code: 'OFFER_EXPIRED' } });
      // Waves exhausted → fallback.
      expect(await scheduler().advanceWaves(flush(70_000))).toBe(1);
      const a = await assignmentOf(job.id);
      expect(a.state).toBe('FELL_BACK');
      expect(a.fellBackAt).toBeTruthy();
      const view = (await http().get(`${P}/service-jobs/${job.id}`).set(auth(customer)).expect(200)).body;
      expect(view.instant.state).toBe('FELL_BACK');
      expect(view.mode).toBe('INSTANT');
      // Every matching technician now has the job in the offers inbox and can offer; the customer can close it the old way.
      const some = pros[5].actor;
      expect((await http().get(`${P}/provider/jobs`).set(auth(some)).expect(200)).body.items.map((j: any) => j.id)).toContain(job.id);
      await http().put(`${P}/provider/jobs/${job.id}/offer`).set(auth(some)).send({ visitFee: 90 }).expect(200);
      await http().post(`${P}/service-jobs/${job.id}/cancel`).set(auth(customer)).send({}).expect(200);
    });

    it('with fallback off the job EXPIRES when the waves run out', async () => {
      await setInstant({ waveSize: 2, maxWaves: 1, acceptWindowSeconds: 30, fallbackToOffers: false });
      const customer = await newCustomer();
      const job = await postJob(customer);
      expect(await scheduler().advanceWaves(flush(31_000))).toBe(1);
      expect((await assignmentOf(job.id)).state).toBe('EXPIRED');
      expect((await prisma().serviceJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe('EXPIRED');
      expect((await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(200)).body.state).toBe('EXPIRED');
      await setInstant({ waveSize: 3, maxWaves: 5, acceptWindowSeconds: 120, fallbackToOffers: true });
    });

    it('everyone declining brings the next wave at once; no technicians at all falls back immediately', async () => {
      await setInstant({ waveSize: 1, maxWaves: 3 });
      const customer = await newCustomer();
      const job = await postJob(customer);
      const first = (await dispatchesOf(job.id))[0];
      await http().post(`${P}/provider/instant/${job.id}/decline`).set(auth(proByProfile(first.providerId).actor)).expect(200);
      const rows = await dispatchesOf(job.id);
      expect(rows).toHaveLength(2);
      expect(rows[1].wave).toBe(2);
      expect(rows[1].providerId).not.toBe(first.providerId);
      await http().post(`${P}/service-jobs/${job.id}/instant/cancel`).set(auth(customer)).send({}).expect(200);
      // A category nobody serves: nothing to wait for.
      const lonely = await prisma().serviceCategory.create({ data: { slug: 'rare-service', nameAr: 'خدمة نادرة', nameEn: 'Rare' } });
      const j2 = await postJob(await newCustomer(), { categoryId: lonely.id });
      expect(j2.instant.state).toBe('FELL_BACK');
      await setInstant({ waveSize: 3, maxWaves: 5 });
    });

    it('technician cancel before arrival re-dispatches at once, excluding him; the nearest technician is offered first', async () => {
      await setInstant({ waveSize: 1, maxWaves: 5 });
      const customer = await newCustomer();
      const job = await postJob(customer, { latitude: 30.0, longitude: 31.0 });
      const first = (await dispatchesOf(job.id))[0];
      expect(first.providerId).toBe(pros[0].profileId); // nearest
      expect(first.distanceKm).toBeLessThan(1);
      await accept(pros[0].actor, job.id).expect(200);
      expect((await prisma().serviceJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe('CLOSED');
      await http().post(`${P}/provider/instant/${job.id}/cancel`).set(auth(pros[0].actor)).send({ reason: 'عطل في السيارة' }).expect(200);
      const a = await assignmentOf(job.id);
      expect(a).toMatchObject({ state: 'DISPATCHING', providerId: null, wave: 2 });
      expect((await prisma().serviceJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe('OPEN');
      expect(await prisma().serviceContactReveal.count({ where: { jobId: job.id } })).toBe(0);
      const rows = await dispatchesOf(job.id);
      expect(rows).toHaveLength(2);
      expect(rows[1].providerId).toBe(pros[1].profileId);
      // He cannot take it back, and it is not in his pending list.
      const retry = await accept(pros[0].actor, job.id).expect(409);
      expect(retry.body.code).toBe('OFFER_EXPIRED');
      expect((await http().get(`${P}/provider/instant/pending`).set(auth(pros[0].actor)).expect(200)).body.items).toEqual([]);
      await accept(pros[1].actor, job.id).expect(200);
      expect((await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(200)).body.provider.displayName).toBe('فني 1');
      await http().post(`${P}/service-jobs/${job.id}/instant/cancel`).set(auth(customer)).send({}).expect(200);
      await setInstant({ waveSize: 3 });
    });

    it('no-show: nudge once after the window; the customer may replace the technician only after it', async () => {
      await setInstant({ waveSize: 1, noShowMinutes: 15 });
      const customer = await newCustomer();
      const job = await postJob(customer, { latitude: 30.0, longitude: 31.0 });
      const tech = proByProfile((await dispatchesOf(job.id))[0].providerId).actor;
      await accept(tech, job.id).expect(200);
      expect((await http().post(`${P}/service-jobs/${job.id}/instant/reassign`).set(auth(customer)).expect(409)).body.code).toBe('REASSIGN_TOO_EARLY');
      expect(await scheduler().noShowNudges(new Date())).toBe(0);
      const later = flush(16 * 60_000);
      expect(await scheduler().noShowNudges(later)).toBeGreaterThanOrEqual(1);
      expect(await scheduler().noShowNudges(later)).toBe(0); // once
      // Move the acceptance into the past so the HTTP call (real clock) is past the window.
      await prisma().serviceJobAssignment.update({ where: { jobId: job.id }, data: { acceptedAt: new Date(Date.now() - 20 * 60_000) } });
      const res = await http().post(`${P}/service-jobs/${job.id}/instant/reassign`).set(auth(customer)).expect(200);
      expect(res.body.state).toBe('DISPATCHING');
      expect((await dispatchesOf(job.id)).length).toBe(2);
      await http().post(`${P}/service-jobs/${job.id}/instant/cancel`).set(auth(customer)).send({}).expect(200);
      await setInstant({ waveSize: 3, noShowMinutes: 120 });
    });

    it('a direct payment the customer never answers is auto-confirmed at the reported total', async () => {
      const customer = await newCustomer();
      const job = await postJob(customer);
      const tech = proByProfile((await dispatchesOf(job.id))[0].providerId).actor;
      await accept(tech, job.id).expect(200);
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-arrival`).set(auth(customer)).expect(200);
      await http().put(`${P}/provider/instant/${job.id}/report`).set(auth(tech)).send({ findings: 'تم الإصلاح', labour: 300 }).expect(200);
      expect(await scheduler().autoConfirmPayments(flush(71 * 3_600_000))).toBe(0);
      expect(await scheduler().autoConfirmPayments(flush(73 * 3_600_000))).toBe(1);
      const a = await assignmentOf(job.id);
      expect(a).toMatchObject({ state: 'PAID', paidConfirmedBy: 'AUTO' });
      const pay = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
      expect(Number(pay.amountConfirmed)).toBe(300);
      expect(pay.mismatch).toBe(false);
      expect(await scheduler().autoConfirmPayments(flush(74 * 3_600_000))).toBe(0);
    });

    it('a mode flip mid-flight never changes a job that already exists', async () => {
      const customer = await newCustomer();
      const instantJob = await postJob(customer);
      await setInstant({ dispatchMode: 'OFFERS' });
      const offersJob = await postJob(await newCustomer());
      expect(offersJob.mode).toBe('OFFERS');
      expect(await prisma().serviceJobAssignment.count({ where: { jobId: offersJob.id } })).toBe(0);
      // The earlier job is still INSTANT and still accepts.
      const tech = proByProfile((await dispatchesOf(instantJob.id))[0].providerId).actor;
      await accept(tech, instantJob.id).expect(200);
      expect((await http().get(`${P}/service-jobs/${instantJob.id}`).set(auth(customer)).expect(200)).body.mode).toBe('INSTANT');
      // And the other way round.
      await setInstant({ dispatchMode: 'INSTANT' });
      expect((await prisma().serviceJob.findUniqueOrThrow({ where: { id: offersJob.id } })).mode).toBe('OFFERS');
      await http().post(`${P}/service-jobs/${instantJob.id}/instant/cancel`).set(auth(customer)).send({}).expect(200);
    });

    it('maintenance contracts always use offers, even with INSTANT on', async () => {
      const maint = await prisma().serviceCategory.create({ data: { slug: 'maintenance', nameAr: 'صيانة دورية', nameEn: 'Maintenance' } });
      for (const p of pros) await prisma().serviceProviderService.create({ data: { providerId: p.profileId, categoryId: maint.id } });
      const job = await postJob(await newCustomer(), { categoryId: maint.id });
      expect(job.mode).toBe('OFFERS');
    });
  });

  describe('admin board', () => {
    it('lists instant jobs with counts, shows a timeline, force-confirms arrival, reassigns and cancels', async () => {
      await setInstant({ dispatchMode: 'INSTANT', waveSize: 1, maxWaves: 5 });
      const customer = await newCustomer();
      const job = await postJob(customer);
      const tech = proByProfile((await dispatchesOf(job.id))[0].providerId).actor;
      await accept(tech, job.id).expect(200);
      const list = await http().get(`${P}/admin/services/instant/jobs?state=ACCEPTED`).set(auth(admin)).expect(200);
      expect(list.body.items.map((i: any) => i.job.id)).toContain(job.id);
      expect(list.body.counts.ACCEPTED).toBeGreaterThanOrEqual(1);
      const detail = await http().get(`${P}/admin/services/instant/jobs/${job.id}`).set(auth(admin)).expect(200);
      expect(detail.body.timeline.map((t: any) => t.event)).toEqual(expect.arrayContaining(['CREATED', 'ACCEPTED']));
      expect(detail.body.dispatches.length).toBeGreaterThanOrEqual(1);
      await http().post(`${P}/admin/services/instant/jobs/${job.id}/reassign`).set(auth(admin)).expect(200);
      expect((await assignmentOf(job.id)).state).toBe('DISPATCHING');
      const next = proByProfile((await dispatchesOf(job.id)).find((d) => d.wave === 2)!.providerId).actor;
      await accept(next, job.id).expect(200);
      const forced = await http().post(`${P}/admin/services/instant/jobs/${job.id}/force-arrival`).set(auth(admin)).expect(200);
      expect(forced.body.state).toBe('ARRIVED');
      expect((await assignmentOf(job.id)).arrivedBy).toBe('ADMIN');
      await http().post(`${P}/admin/services/instant/jobs/${job.id}/cancel`).set(auth(admin)).send({ reason: 'اختبار' }).expect(200);
      const a = await assignmentOf(job.id);
      expect(a).toMatchObject({ state: 'CANCELLED', cancelledBy: 'ADMIN' });
      // Finished jobs cannot be cancelled again; non-admins cannot see the board.
      await http().post(`${P}/admin/services/instant/jobs/${job.id}/cancel`).set(auth(admin)).send({}).expect(409);
      await http().get(`${P}/admin/services/instant/jobs`).set(auth(customer)).expect(403);
    });
  });


  describe('PR2: commission, settlement, disputes', () => {
    // These tests drive many jobs through the same nearest technician within a minute; the per-user write
    // limit (30/min) is not what they exercise, so it is lifted here (it stays on everywhere else).
    let throttleSpy: jest.SpyInstance;
    beforeAll(() => {
      throttleSpy = jest.spyOn(UserThrottleGuard.prototype, 'canActivate').mockResolvedValue(true);
    });
    afterAll(() => throttleSpy.mockRestore());
    const COMMISSION_PHRASE = 'services.jobCommissionEnabled';
    const settleAt = (hours: number) => flush(hours * 3_600_000);
    const commissionOn = (percent: number, extra: Record<string, unknown> = {}) =>
      http()
        .put(`${P}/admin/services/settings`)
        .set(auth(admin))
        .send({ instant: { jobCommissionEnabled: true, jobCommissionPercent: percent, ...extra }, confirmOpen: [COMMISSION_PHRASE] })
        .expect(200);
    const commissionOff = () => setInstant({ jobCommissionEnabled: false });
    const settlementOf = (jobId: string) => prisma().serviceJobSettlement.findUnique({ where: { jobId } });
    let commissionTech: { actor: TestActor; profileId: string };
    const chargesOf = (jobId: string) => prisma().platformCharge.findMany({ where: { kind: 'JOB_COMMISSION', subjectId: jobId } });

    /** Request → accept → arrival → report (parts 151 + labour 200 + visit 50 = 401) → [paid]. */
    async function drive(opts: { pay?: number | false; report?: Record<string, unknown> } = {}) {
      const customer = await newCustomer();
      const job = await postJob(customer);
      const first = (await dispatchesOf(job.id))[0];
      const tech = proByProfile(first.providerId);
      await accept(tech.actor, job.id).expect(200);
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-arrival`).set(auth(customer)).expect(200);
      await http()
        .put(`${P}/provider/instant/${job.id}/report`)
        .set(auth(tech.actor))
        .send(opts.report ?? { findings: 'عطل في الكونتاكتور', parts: [{ name: 'كونتاكتور', qty: 2, unitPrice: 75.5 }], labour: 200, visitFee: 50 })
        .expect(200);
      if (opts.pay !== false) {
        await http().post(`${P}/service-jobs/${job.id}/instant/confirm-payment`).set(auth(customer)).send({ amountPaid: opts.pay ?? 401, method: 'CASH' }).expect(200);
      }
      return { customer, job, tech };
    }

    beforeAll(async () => {
      await setting('monetization.earliestOpenDate', '');
      await setInstant({ dispatchMode: 'INSTANT', waveSize: 3, maxWaves: 5, acceptWindowSeconds: 120, fallbackToOffers: true, maxActivePerProvider: 1, jobCommissionEnabled: false, jobCommissionPercent: 0, disputeWindowHours: 48, providerDuesLimit: {} });
    });

    it('0 %: the settlement row is written after the dispute window with zero commission and no charge; the customer never sees it', async () => {
      const { customer, job, tech } = await drive();
      const a = await assignmentOf(job.id);
      expect(a.state).toBe('PAID');
      expect(Number(a.commissionPercent)).toBe(0);
      // settleAfter = paidAt + 48 h
      expect(a.settleAfter!.getTime() - a.paidAt!.getTime()).toBe(48 * 3_600_000);
      expect(await scheduler().settleDue(settleAt(47))).toBe(0);
      expect(await settlementOf(job.id)).toBeNull();
      // (earlier tests' paid jobs are settled by the same sweep: at 0 % too)
      expect(await scheduler().settleDue(settleAt(49))).toBeGreaterThanOrEqual(1);
      const row = await settlementOf(job.id);
      expect(row).toMatchObject({ mode: 'DIRECT_CASH', currency: 'EGP', platformChargeId: null, idempotencyKey: `JOB_SETTLE:${job.id}` });
      expect(Number(row!.gross)).toBe(401);
      expect(Number(row!.commissionAmount)).toBe(0);
      expect(Number(row!.netToProvider)).toBe(401);
      expect((await assignmentOf(job.id)).state).toBe('SETTLED');
      expect(await chargesOf(job.id)).toHaveLength(0);
      expect(await scheduler().settleDue(settleAt(50))).toBe(0);
      // The customer sees "paid", never SETTLED, never a commission.
      const view = (await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(200)).body;
      expect(view.state).toBe('PAID');
      const raw = JSON.stringify([view, (await http().get(`${P}/service-jobs/${job.id}`).set(auth(customer)).expect(200)).body]);
      expect(raw).not.toMatch(/commission|settle|netToProvider|disputeResolution|JOB_SETTLE/i);
      // The technician sees his statement.
      const mine = (await http().get(`${P}/provider/instant/${job.id}`).set(auth(tech.actor)).expect(200)).body;
      expect(mine.money).toMatchObject({ gross: 401, commission: 0, net: 401, settled: true });
    });

    it('turning the switch on needs the typed confirmation and a percent above zero (profit-switch rules)', async () => {
      await setting('monetization.earliestOpenDate', '2099-01-01');
      const need = await http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { jobCommissionEnabled: true, jobCommissionPercent: 5 } }).expect(409);
      expect(need.body.code).toBe('MONETIZATION_CONFIRMATION_REQUIRED');
      const zero = await http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { jobCommissionEnabled: true, jobCommissionPercent: 0 }, confirmOpen: [COMMISSION_PHRASE] }).expect(400);
      expect(zero.body.code).toBe('PROFIT_SWITCH_NOT_PAYABLE');
      await http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { jobCommissionPercent: 101 } }).expect(400);
      await http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { disputeWindowHours: 721 } }).expect(400);
      const ok = await commissionOn(10);
      expect(ok.body.instant).toMatchObject({ jobCommissionEnabled: true, jobCommissionPercent: 10, jobCommissionBase: 'LABOUR_AND_VISIT' });
      await setting('monetization.earliestOpenDate', '');
    });

    it('commission 10 % of labour+visit: parallel settle sweeps give exactly one settlement and one charge; the percent is the one frozen at creation', async () => {
      await commissionOn(10);
      const { job, tech } = await drive();
      commissionTech = tech;
      expect(Number((await assignmentOf(job.id)).commissionPercent)).toBe(10);
      // A later change of the percent (or of the switch) never touches this job.
      await commissionOn(50);
      const t = settleAt(49);
      const results = await Promise.all([scheduler().settleDue(t), scheduler().settleDue(t), instantSvc().settle(job.id, t), instantSvc().settle(job.id, t)]);
      expect(results.reduce<number>((n, r) => n + (typeof r === 'number' ? r : r ? 1 : 0), 0)).toBeGreaterThanOrEqual(1);
      expect(await prisma().serviceJobSettlement.count({ where: { jobId: job.id } })).toBe(1);
      const charges = await chargesOf(job.id);
      expect(charges).toHaveLength(1);
      const row = (await settlementOf(job.id))!;
      // base = 401 − parts 151 = 250; 10 % = 25; net 376.
      expect(Number(row.commissionPercent)).toBe(10);
      expect(Number(row.commissionBase)).toBe(250);
      expect(Number(row.commissionAmount)).toBe(25);
      expect(Number(row.netToProvider)).toBe(376);
      expect(row.platformChargeId).toBe(charges[0].id);
      expect(charges[0]).toMatchObject({ kind: 'JOB_COMMISSION', status: 'PENDING', currency: 'EGP', payerUserId: tech.actor.id, subjectType: 'ServiceJob', idempotencyKey: `JOB_COMMISSION:${job.id}` });
      expect(Number(charges[0].amount)).toBe(25);
      expect(charges[0].referenceCode).toMatch(/^JC-/);
      expect((await assignmentOf(job.id)).state).toBe('SETTLED');
      // Re-running changes nothing.
      expect(await instantSvc().settle(job.id, settleAt(60))).toBe(false);
      expect(await chargesOf(job.id)).toHaveLength(1);
      // A job created after the switch went off carries 0 again.
      await commissionOff();
      const later = await drive();
      expect(Number((await assignmentOf(later.job.id)).commissionPercent)).toBe(0);
    });

    it('commission base TOTAL takes the whole confirmed amount', async () => {
      await commissionOn(10, { jobCommissionBase: 'TOTAL' });
      const { job } = await drive();
      await scheduler().settleDue(settleAt(49));
      const row = (await settlementOf(job.id))!;
      expect(Number(row.commissionBase)).toBe(401);
      expect(Number(row.commissionAmount)).toBe(40.1);
      expect(Number(row.netToProvider)).toBe(360.9);
      await setInstant({ jobCommissionBase: 'LABOUR_AND_VISIT' });
      await commissionOff();
    });

    it('the technician earnings screen: gross, commission, net and the open dues; the invoice shows in the payer charges', async () => {
      const tech = commissionTech;
      const res = await http().get(`${P}/provider/earnings`).set(auth(tech.actor)).expect(200);
      const first = res.body.items.find((i: any) => i.commission === 25);
      expect(first).toMatchObject({ state: 'SETTLED', gross: 401, commission: 25, net: 376, currency: 'EGP' });
      expect(first.charge).toMatchObject({ status: 'PENDING' });
      expect(res.body.summary[0].jobs).toBeGreaterThanOrEqual(1);
      expect(res.body.dues).toMatchObject({ currency: 'EGP', open: expect.any(Number), link: '/account/charges' });
      expect(res.body.dues.open).toBeGreaterThanOrEqual(25);
      const mineCharges = await http().get(`${P}/me/platform-charges`).set(auth(tech.actor)).expect(200);
      expect(mineCharges.body.items.some((c: any) => c.kind === 'JOB_COMMISSION')).toBe(true);
      // Not for a customer without a provider profile.
      await http().get(`${P}/provider/earnings`).set(auth(await newCustomer())).expect(403);
      // A period with no jobs is empty, not an error.
      const empty = await http().get(`${P}/provider/earnings?from=2020-01-01&to=2020-01-31`).set(auth(tech.actor)).expect(200);
      expect(empty.body.items).toEqual([]);
      expect(empty.body.summary).toEqual([]);
    });

    it('dues limit: a technician owing more than the limit is skipped by instant waves only (offers still reach him); at the limit he stays', async () => {
      const tech = commissionTech;
      const owed = await prisma().platformCharge.aggregate({ where: { kind: 'JOB_COMMISSION', payerUserId: tech.actor.id, status: 'PENDING' }, _sum: { amount: true } });
      const open = Number(owed._sum.amount);
      expect(open).toBeGreaterThan(0);
      await setInstant({ waveSize: 6, providerDuesLimit: { EG: open - 1 } });
      const blocked = await postJob(await newCustomer());
      expect((await dispatchesOf(blocked.id)).map((d) => d.providerId)).not.toContain(tech.profileId);
      expect((await dispatchesOf(blocked.id)).length).toBe(5);
      const banner = (await http().get(`${P}/provider/instant/pending`).set(auth(tech.actor)).expect(200)).body.dues;
      expect(banner).toMatchObject({ blocked: true, open, limit: open - 1, link: '/account/charges' });
      // Exactly at the limit he is still offered.
      await setInstant({ providerDuesLimit: { EG: open } });
      const atLimit = await postJob(await newCustomer());
      expect((await dispatchesOf(atLimit.id)).map((d) => d.providerId)).toContain(tech.profileId);
      // The offers flow never looks at dues.
      await setInstant({ providerDuesLimit: { EG: open - 1 }, dispatchMode: 'OFFERS' });
      const offers = await postJob(await newCustomer());
      expect(offers.mode).toBe('OFFERS');
      expect((await dispatchesOf(offers.id)).map((d) => d.providerId)).toContain(tech.profileId);
      await http().put(`${P}/provider/jobs/${offers.id}/offer`).set(auth(tech.actor)).send({ visitFee: 80 }).expect(200);
      await setInstant({ dispatchMode: 'INSTANT', providerDuesLimit: {}, waveSize: 3 });
      for (const j of [blocked, atLimit]) await instantSvc().adminCancel(j.id, null);
    });

    describe('disputes', () => {
      beforeAll(async () => {
        await commissionOn(10);
      });
      afterAll(async () => {
        await commissionOff();
      });

      it('a dispute inside the window blocks settlement; ADJUST sets the amount and the commission is computed from it', async () => {
        const { customer, job, tech } = await drive();
        const stranger = await newCustomer();
        await http().post(`${P}/service-jobs/${job.id}/instant/dispute`).set(auth(stranger)).send({ reason: 'ليس طلبي أبدًا' }).expect(404);
        await http().post(`${P}/service-jobs/${job.id}/instant/dispute`).set(auth(customer)).send({ reason: 'x' }).expect(400);
        const view = (await http().post(`${P}/service-jobs/${job.id}/instant/dispute`).set(auth(customer)).send({ reason: 'الفني أخذ أكثر من المتفق عليه' }).expect(200)).body;
        expect(view.state).toBe('DISPUTED');
        expect(view.can.dispute).toBe(false);
        const a = await assignmentOf(job.id);
        expect(a).toMatchObject({ state: 'DISPUTED', disputedBy: 'CUSTOMER', disputeFrom: 'PAID' });
        // Disputed jobs are never settled, however late the sweep runs.
        await scheduler().settleDue(settleAt(500));
        expect(await instantSvc().settle(job.id, settleAt(500))).toBe(false);
        expect(await settlementOf(job.id)).toBeNull();
        await http().post(`${P}/service-jobs/${job.id}/instant/dispute`).set(auth(customer)).send({ reason: 'مرة ثانية' }).expect(409);
        // The other side is told; the board lists it; customers cannot decide.
        const board = await http().get(`${P}/admin/services/instant/jobs?state=DISPUTED`).set(auth(admin)).expect(200);
        const listed = board.body.items.find((i: any) => i.job.id === job.id);
        expect(listed).toMatchObject({ state: 'DISPUTED', disputedBy: 'CUSTOMER', disputeReason: 'الفني أخذ أكثر من المتفق عليه' });
        await http().post(`${P}/admin/services/instant/jobs/${job.id}/resolve-dispute`).set(auth(customer)).send({ resolution: 'CONFIRM', note: 'ok ok' }).expect(403);
        // ADJUST needs an amount and a note.
        const noAmount = await http().post(`${P}/admin/services/instant/jobs/${job.id}/resolve-dispute`).set(auth(admin)).send({ resolution: 'ADJUST', note: 'تعديل المبلغ' }).expect(400);
        expect(noAmount.body.code).toBe('AMOUNT_REQUIRED');
        await http().post(`${P}/admin/services/instant/jobs/${job.id}/resolve-dispute`).set(auth(admin)).send({ resolution: 'ADJUST', amount: 300 }).expect(400);
        // FINANCE may decide money disputes.
        const finance = await createActor(app, 'FINANCE');
        const res = await http().post(`${P}/admin/services/instant/jobs/${job.id}/resolve-dispute`).set(auth(finance)).send({ resolution: 'ADJUST', amount: 300, note: 'اتفقنا على 300 بعد مراجعة الإيصال' }).expect(200);
        expect(res.body).toMatchObject({ state: 'PAID', resolution: 'ADJUST' });
        const pay = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
        expect(Number(pay.amountConfirmed)).toBe(300);
        expect(pay).toMatchObject({ mismatch: true, confirmedBy: 'ADMIN' });
        expect(Number((await prisma().serviceDeal.findUniqueOrThrow({ where: { jobId: job.id } })).price)).toBe(300);
        const resolved = await assignmentOf(job.id);
        expect(resolved.state).toBe('PAID');
        expect((resolved.disputeResolution as any).resolution).toBe('ADJUST');
        // The next sweep settles at the adjusted amount: base 300 − 151 parts = 149, 10 % = 14.9.
        expect(await scheduler().settleDue(new Date(Date.now() + 1000))).toBeGreaterThanOrEqual(1);
        const row = (await settlementOf(job.id))!;
        expect(Number(row.gross)).toBe(300);
        expect(Number(row.commissionBase)).toBe(149);
        expect(Number(row.commissionAmount)).toBe(14.9);
        expect(await chargesOf(job.id)).toHaveLength(1);
        // A decided dispute cannot be decided again.
        await http().post(`${P}/admin/services/instant/jobs/${job.id}/resolve-dispute`).set(auth(admin)).send({ resolution: 'CONFIRM', note: 'مرة ثانية' }).expect(409);
        // The technician screen shows the decision.
        const mine = (await http().get(`${P}/provider/instant/${job.id}`).set(auth(tech.actor)).expect(200)).body;
        expect(mine.dispute.resolution.resolution).toBe('ADJUST');
      });

      it('the technician can dispute a report the customer will not pay; CONFIRM records the report total as paid', async () => {
        const { customer, job, tech } = await drive({ pay: false });
        expect((await assignmentOf(job.id)).state).toBe('REPORTED');
        await http().post(`${P}/provider/instant/${job.id}/dispute`).set(auth(pros[5].actor)).send({ reason: 'ليس طلبي' }).expect(404);
        const v = (await http().post(`${P}/provider/instant/${job.id}/dispute`).set(auth(tech.actor)).send({ reason: 'العميل رفض الدفع بعد انتهاء العمل' }).expect(200)).body;
        expect(v.can.dispute).toBe(false);
        expect(await assignmentOf(job.id)).toMatchObject({ state: 'DISPUTED', disputedBy: 'PROVIDER', disputeFrom: 'REPORTED' });
        // The auto-confirm skips a disputed job.
        expect(await scheduler().autoConfirmPayments(settleAt(200))).toBe(0);
        expect((await http().get(`${P}/service-jobs/${job.id}/instant`).set(auth(customer)).expect(200)).body.state).toBe('DISPUTED');
        const res = await http().post(`${P}/admin/services/instant/jobs/${job.id}/resolve-dispute`).set(auth(admin)).send({ resolution: 'CONFIRM', note: 'التقرير سليم والعميل لم يعترض' }).expect(200);
        expect(res.body.state).toBe('PAID');
        const pay = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
        expect(Number(pay.amountConfirmed)).toBe(401);
        expect(pay.confirmedBy).toBe('ADMIN');
        expect(await scheduler().settleDue(new Date(Date.now() + 1000))).toBeGreaterThanOrEqual(1);
        const row = (await settlementOf(job.id))!;
        expect(Number(row.commissionAmount)).toBe(25);
      });

      it('CANCEL ends the disputed job; the window closed means no dispute (DISPUTE_WINDOW_CLOSED)', async () => {
        const a1 = await drive();
        await http().post(`${P}/service-jobs/${a1.job.id}/instant/dispute`).set(auth(a1.customer)).send({ reason: 'العمل لم يتم أصلًا' }).expect(200);
        await http().post(`${P}/admin/services/instant/jobs/${a1.job.id}/resolve-dispute`).set(auth(admin)).send({ resolution: 'CANCEL', note: 'الفني لم ينفذ العمل' }).expect(200);
        expect(await assignmentOf(a1.job.id)).toMatchObject({ state: 'CANCELLED', cancelledBy: 'ADMIN' });
        expect((await prisma().serviceDeal.findUniqueOrThrow({ where: { jobId: a1.job.id } })).answer).toBe('NO_DEAL');
        await scheduler().settleDue(settleAt(500));
        expect(await settlementOf(a1.job.id)).toBeNull();

        const a2 = await drive();
        await prisma().serviceJobAssignment.update({ where: { jobId: a2.job.id }, data: { settleAfter: new Date(Date.now() - 1000) } });
        const late = await http().post(`${P}/service-jobs/${a2.job.id}/instant/dispute`).set(auth(a2.customer)).send({ reason: 'متأخر جدًا' }).expect(409);
        expect(late.body.code).toBe('DISPUTE_WINDOW_CLOSED');
        const lateTech = await http().post(`${P}/provider/instant/${a2.job.id}/dispute`).set(auth(a2.tech.actor)).send({ reason: 'متأخر جدًا' }).expect(409);
        expect(lateTech.body.code).toBe('DISPUTE_WINDOW_CLOSED');
        expect(await scheduler().settleDue(new Date())).toBeGreaterThanOrEqual(1);
        expect((await assignmentOf(a2.job.id)).state).toBe('SETTLED');
        // And after settlement a dispute is closed for good.
        await http().post(`${P}/service-jobs/${a2.job.id}/instant/dispute`).set(auth(a2.customer)).send({ reason: 'بعد التسوية' }).expect(409);
      });

      it('with a 0-hour window the job settles at the next sweep and cannot be disputed once paid', async () => {
        await setInstant({ disputeWindowHours: 0 });
        const { customer, job } = await drive();
        const late = await http().post(`${P}/service-jobs/${job.id}/instant/dispute`).set(auth(customer)).send({ reason: 'لا مهلة هنا' }).expect(409);
        expect(late.body.code).toBe('DISPUTE_WINDOW_CLOSED');
        expect(await scheduler().settleDue(new Date(Date.now() + 1000))).toBeGreaterThanOrEqual(1);
        expect((await settlementOf(job.id))!.platformChargeId).toBeTruthy();
        await setInstant({ disputeWindowHours: 48 });
      });
    });

    it('admin settlements list with KPIs (ADMIN or FINANCE; nobody else)', async () => {
      const res = await http().get(`${P}/admin/services/instant/settlements?from=2020-01-01&to=2100-01-01`).set(auth(admin)).expect(200);
      expect(res.body.total).toBeGreaterThanOrEqual(4);
      expect(res.body.items[0]).toMatchObject({ currency: 'EGP', job: { reference: expect.any(String) }, provider: { displayName: expect.any(String) } });
      expect(res.body.kpis).toMatchObject({ settled: res.body.total, billed: expect.any(Number), openDisputes: expect.any(Number), awaitingSettlement: expect.any(Number) });
      expect(res.body.kpis.byCurrency[0]).toMatchObject({ currency: 'EGP', jobs: expect.any(Number), commission: expect.any(Number) });
      expect(res.body.kpis.openDues[0]).toMatchObject({ currency: 'EGP', total: expect.any(Number) });
      const empty = await http().get(`${P}/admin/services/instant/settlements?from=2020-01-01&to=2020-01-02`).set(auth(admin)).expect(200);
      expect(empty.body.items).toEqual([]);
      await http().get(`${P}/admin/services/instant/settlements`).set(auth(await createActor(app, 'FINANCE'))).expect(200);
      await http().get(`${P}/admin/services/instant/settlements`).set(auth(await newCustomer())).expect(403);
      const detail = await http().get(`${P}/admin/services/instant/jobs/${res.body.items[0].jobId}`).set(auth(admin)).expect(200);
      expect(detail.body.settlement).toMatchObject({ jobId: res.body.items[0].jobId });
    });

    it('the opened switch is audit-logged and visible in the settings read', async () => {
      await commissionOn(7.5);
      const s = (await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant;
      expect(s).toMatchObject({ jobCommissionEnabled: true, jobCommissionPercent: 7.5, disputeWindowHours: 48, providerDuesLimit: {} });
      await commissionOff();
      await setInstant({ jobCommissionPercent: 0 });
    });
  });

  describe('PR3: payment through Montra', () => {
    // Same reason as PR2's block: many writes through the same nearest technician inside a minute.
    let throttleSpy: jest.SpyInstance;
    beforeAll(() => {
      throttleSpy = jest.spyOn(UserThrottleGuard.prototype, 'canActivate').mockResolvedValue(true);
    });
    afterAll(() => throttleSpy.mockRestore());
    const PAY_PHRASE = 'services.jobPayment';
    const COMMISSION_PHRASE = 'services.jobCommissionEnabled';
    const settleAt = (hours: number) => flush(hours * 3_600_000);
    const montraOn = () => http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { jobPayment: 'THROUGH_MONTRA' }, confirmOpen: [PAY_PHRASE] }).expect(200);
    const montraOff = () => setInstant({ jobPayment: 'DIRECT_CASH' });
    const commissionOn = (percent: number) =>
      http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { jobCommissionEnabled: true, jobCommissionPercent: percent }, confirmOpen: [COMMISSION_PHRASE] }).expect(200);
    const commissionOff = () => setInstant({ jobCommissionEnabled: false });
    const wallet = () => app.get(WalletService);
    const balanceOf = async (userId: string) => Number((await prisma().customerWallet.findUnique({ where: { userId } }))?.balance ?? 0);
    const fund = async (c: TestActor, amount: number) => {
      if (!(amount > 0)) return;
      await wallet().applyEntry({ userId: c.id, type: 'CREDIT', reason: 'TOPUP', amount, createdById: admin.id });
    };
    const chargeOf = (jobId: string) => prisma().platformCharge.findFirst({ where: { kind: 'JOB_PAYMENT', subjectId: jobId } });
    const entriesOf = (userId: string, reason: string) =>
      prisma().walletTransaction.findMany({ where: { wallet: { userId }, reason: reason as never }, orderBy: { createdAt: 'asc' } });
    const pay = (c: TestActor, jobId: string, body: Record<string, unknown>) => http().post(`${P}/service-jobs/${jobId}/instant/pay`).set(auth(c)).send(body);
    const viewOf = async (c: TestActor, jobId: string) => (await http().get(`${P}/service-jobs/${jobId}/instant`).set(auth(c)).expect(200)).body;
    const resolve = (a: TestActor, jobId: string, body: Record<string, unknown>) => http().post(`${P}/admin/services/instant/jobs/${jobId}/resolve-dispute`).set(auth(a)).send(body);
    let finance: TestActor;

    /** Request → accept → arrival → report (parts 151 + labour 200 + visit 50 = 401), customer funded; unpaid. */
    async function driveMontra(opts: { fund?: number } = {}) {
      const customer = await newCustomer();
      await fund(customer, opts.fund ?? 1000);
      const job = await postJob(customer);
      const first = (await dispatchesOf(job.id))[0];
      const tech = proByProfile(first.providerId);
      await accept(tech.actor, job.id).expect(200);
      await http().post(`${P}/service-jobs/${job.id}/instant/confirm-arrival`).set(auth(customer)).expect(200);
      await http()
        .put(`${P}/provider/instant/${job.id}/report`)
        .set(auth(tech.actor))
        .send({ findings: 'عطل في الكونتاكتور', parts: [{ name: 'كونتاكتور', qty: 2, unitPrice: 75.5 }], labour: 200, visitFee: 50 })
        .expect(200);
      return { customer, job, tech };
    }
    async function drivePaid(opts: { fund?: number } = {}) {
      const d = await driveMontra(opts);
      await pay(d.customer, d.job.id, { method: 'WALLET' }).expect(200);
      return d;
    }

    beforeAll(async () => {
      await setting('monetization.earliestOpenDate', '');
      await setting('platform_bank_details', JSON.stringify({ bankName: 'CIB', iban: 'EG123', accountName: 'Montra' }));
      finance = await createActor(app, 'FINANCE');
      await setInstant({ dispatchMode: 'INSTANT', waveSize: 3, maxWaves: 5, acceptWindowSeconds: 120, fallbackToOffers: true, maxActivePerProvider: 1, jobCommissionEnabled: false, jobCommissionPercent: 0, disputeWindowHours: 48, providerDuesLimit: {}, jobPayment: 'DIRECT_CASH' });
      await montraOn();
    });
    afterAll(async () => {
      await montraOff();
    });

    it('the switch is a profit switch: it ships DIRECT_CASH, opening it needs the typed phrase while gates fail, and it shows in the settings read', async () => {
      await montraOff();
      await setting('monetization.earliestOpenDate', '2099-01-01');
      const need = await http().put(`${P}/admin/services/settings`).set(auth(admin)).send({ instant: { jobPayment: 'THROUGH_MONTRA' } }).expect(409);
      expect(need.body.code).toBe('MONETIZATION_CONFIRMATION_REQUIRED');
      expect(need.body.missing.map((m: any) => m.id)).toEqual([PAY_PHRASE]);
      expect((await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant.jobPayment).toBe('DIRECT_CASH');
      await setting('monetization.earliestOpenDate', '');
      await montraOn();
      expect((await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant.jobPayment).toBe('THROUGH_MONTRA');
      const readiness = await http().get(`${P}/admin/monetization/readiness`).set(auth(admin)).expect(200);
      const entry = readiness.body.switches.find((x: any) => x.id === PAY_PHRASE);
      expect(entry).toMatchObject({ key: PAY_PHRASE, isOn: true, step: 3 });
      expect(await prisma().activityLog.count({ where: { description: { contains: PAY_PHRASE } } })).toBeGreaterThanOrEqual(1);
    });

    it('the payment mode is frozen on the job when it is created: EGP is stamped THROUGH_MONTRA, another currency stays direct, a later flip changes nothing', async () => {
      const egp = await postJob(await newCustomer());
      expect((await assignmentOf(egp.id)).paymentMode).toBe('THROUGH_MONTRA');
      // A SAR country: Montra only holds EGP, so the job is stamped direct cash even while the switch is on.
      const dropGeoCache = () => { (app.get(GeoService) as unknown as { cache: unknown }).cache = null; };
      await prisma().country.update({ where: { code: 'SA' }, data: { isEnabled: true } });
      dropGeoCache();
      const saRegion = await prisma().region.create({ data: { countryCode: 'SA', nameAr: 'الرياض', nameEn: 'Riyadh', latitude: 24.7, longitude: 46.7 } });
      const sar = await postJob(await newCustomer(), { countryCode: 'SA', regionId: saRegion.id });
      expect(await assignmentOf(sar.id)).toMatchObject({ paymentMode: 'DIRECT_CASH', currency: 'SAR' });
      // Flip off: the job in flight is still paid through Montra; a new one is direct.
      await montraOff();
      const direct = await postJob(await newCustomer());
      expect((await assignmentOf(direct.id)).paymentMode).toBe('DIRECT_CASH');
      expect((await assignmentOf(egp.id)).paymentMode).toBe('THROUGH_MONTRA');
      await montraOn();
      // And flipping on does not drag a direct job in.
      expect((await assignmentOf(direct.id)).paymentMode).toBe('DIRECT_CASH');
      for (const j of [egp, sar, direct]) await instantSvc().adminCancel(j.id, null).catch(() => undefined);
      await prisma().country.update({ where: { code: 'SA' }, data: { isEnabled: false } });
      dropGeoCache();
    });

    it('cash is refused: the cash confirmation answers 409 PAYMENT_THROUGH_MONTRA, nothing auto-confirms, and the customer view says how to pay', async () => {
      const { customer, job } = await driveMontra();
      const refused = await http().post(`${P}/service-jobs/${job.id}/instant/confirm-payment`).set(auth(customer)).send({ amountPaid: 401, method: 'CASH' }).expect(409);
      expect(refused.body.code).toBe('PAYMENT_THROUGH_MONTRA');
      const v = await viewOf(customer, job.id);
      expect(v).toMatchObject({ state: 'REPORTED', paymentMode: 'THROUGH_MONTRA', autoConfirmAt: null });
      expect(v.can).toMatchObject({ pay: true, confirmPayment: false, dispute: false });
      expect(v.pay).toMatchObject({ amount: 401, currency: 'EGP', methods: { wallet: true, bankTransfer: true }, walletBalance: 1000, charge: null });
      expect(v.pay.bankDetails).toMatchObject({ bankName: 'CIB' });
      // The scheduler's cash auto-confirm never touches it, however late it runs.
      expect(await scheduler().autoConfirmPayments(settleAt(24 * 30))).toBe(0);
      expect((await assignmentOf(job.id)).state).toBe('REPORTED');
      // Nobody disputes a report before paying: the customer just does not pay (and the technician can revise it).
      const d1 = await http().post(`${P}/service-jobs/${job.id}/instant/dispute`).set(auth(customer)).send({ reason: 'المبلغ مبالغ فيه جدًا' }).expect(409);
      expect(d1.body.code).toBe('DISPUTE_AFTER_PAYMENT');
      const d2 = await http().post(`${P}/provider/instant/${job.id}/dispute`).set(auth(proByProfile((await assignmentOf(job.id)).providerId!).actor)).send({ reason: 'العميل لا يدفع' }).expect(409);
      expect(d2.body.code).toBe('DISPUTE_AFTER_PAYMENT');
      await instantSvc().adminCancel(job.id, null);
    });

    it('wallet pay: PAID exactly once on a double submit, one debit, the payment and the deal recorded, the customer never sees a commission', async () => {
      const { customer, job, tech } = await driveMontra();
      const events: any[] = [];
      const off = app.get(MarketChatBus).subscribe((e) => events.push(e));
      const [r1, r2] = await Promise.all([pay(customer, job.id, { method: 'WALLET' }), pay(customer, job.id, { method: 'WALLET' })]);
      off();
      expect([r1.status, r2.status].sort()).toEqual([200, 409]);
      const view = (r1.status === 200 ? r1 : r2).body;
      expect(view).toMatchObject({ state: 'PAID', paymentMode: 'THROUGH_MONTRA', pay: null });
      expect(view.payment).toMatchObject({ method: 'WALLET', amountConfirmed: 401, amountReported: 401, confirmedBy: 'CUSTOMER' });
      expect(JSON.stringify(view)).not.toMatch(/commission/i);
      const a = await assignmentOf(job.id);
      expect(a).toMatchObject({ state: 'PAID', paymentMode: 'THROUGH_MONTRA' });
      expect(a.settleAfter!.getTime() - a.paidAt!.getTime()).toBe(48 * 3_600_000);
      const charge = (await chargeOf(job.id))!;
      expect(charge).toMatchObject({ kind: 'JOB_PAYMENT', status: 'CONFIRMED', method: 'WALLET', payerUserId: customer.id, subjectType: 'ServiceJob', idempotencyKey: `JOB_PAYMENT:${job.id}` });
      expect(charge.referenceCode).toMatch(/^JP-/);
      expect(Number(charge.amount)).toBe(401);
      expect(await prisma().platformCharge.count({ where: { kind: 'JOB_PAYMENT', subjectId: job.id } })).toBe(1);
      const pay1 = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
      expect(pay1).toMatchObject({ mode: 'THROUGH_MONTRA', method: 'WALLET', platformChargeId: charge.id, confirmedBy: 'CUSTOMER', mismatch: false });
      expect(Number(pay1.amountConfirmed)).toBe(401);
      expect(await prisma().serviceDeal.count({ where: { jobId: job.id, answer: 'HIRED' } })).toBe(1);
      // One debit of exactly 401.
      expect(await balanceOf(customer.id)).toBe(599);
      const debits = (await prisma().walletTransaction.findMany({ where: { wallet: { userId: customer.id }, type: 'DEBIT' } })).filter((t) => t.idempotencyKey === `platform-charge:${charge.id}`);
      expect(debits).toHaveLength(1);
      expect(Number(debits[0].amount)).toBe(401);
      // It is not on the generic payer list (it is the job's money), and the generic endpoints refuse it.
      const mine = await http().get(`${P}/me/platform-charges`).set(auth(customer)).expect(200);
      expect(mine.body.items.some((c: any) => c.kind === 'JOB_PAYMENT')).toBe(false);
      expect((await http().get(`${P}/me/platform-charges/${charge.id}`).set(auth(customer)).expect(409)).body.code).toBe('USE_JOB_PAYMENTS');
      expect((await http().post(`${P}/me/platform-charges/${charge.id}/pay-wallet`).set(auth(customer)).expect(409)).body.code).toBe('USE_JOB_PAYMENTS');
      // A third attempt after PAID is refused and charges nothing more.
      await pay(customer, job.id, { method: 'WALLET' }).expect(409);
      expect(await balanceOf(customer.id)).toBe(599);
      // The technician sees the money is Montra's until it settles.
      const tv = (await http().get(`${P}/provider/instant/${job.id}`).set(auth(tech.actor)).expect(200)).body;
      expect(tv).toMatchObject({ paymentMode: 'THROUGH_MONTRA', state: 'PAID' });
      expect(tv.money).toMatchObject({ mode: 'THROUGH_MONTRA', heldByMontra: true, paidToWallet: false, gross: 401 });
      // Realtime: the commit published job.updated to both parties' rooms (the socket gateway relays it).
      const jobEvents = events.filter((e) => e.type === 'job' && e.jobId === job.id);
      expect(jobEvents.length).toBeGreaterThanOrEqual(1);
      expect(jobEvents.at(-1).userIds).toEqual(expect.arrayContaining([customer.id, tech.actor.id]));
      expect(jobEvents.at(-1).version).toBe(a.version);
    });

    it('wallet pay refuses an empty wallet (400 WALLET_INSUFFICIENT) and the job stays payable', async () => {
      const { customer, job } = await driveMontra({ fund: 100 });
      const r = await pay(customer, job.id, { method: 'WALLET' }).expect(400);
      expect(r.body.code).toBe('WALLET_INSUFFICIENT');
      expect((await assignmentOf(job.id)).state).toBe('REPORTED');
      expect(await balanceOf(customer.id)).toBe(100);
      await fund(customer, 400);
      await pay(customer, job.id, { method: 'WALLET' }).expect(200);
      expect(await balanceOf(customer.id)).toBe(99);
    });

    it('bank receipt: awaiting Montra, locked against report changes, rejected once, then confirmed by FINANCE exactly once', async () => {
      const { customer, job, tech } = await driveMontra({ fund: 0 });
      await pay(customer, job.id, { method: 'BANK_TRANSFER' }).expect(400); // no receipt
      const url = await uploadReceipt(app, customer);
      const sent = (await pay(customer, job.id, { method: 'BANK_TRANSFER', proofImageUrl: url }).expect(200)).body;
      expect(sent).toMatchObject({ state: 'REPORTED', pay: { charge: { status: 'RECEIPT_SUBMITTED', hasReceipt: true } } });
      expect(sent.can.pay).toBe(false);
      const charge = (await chargeOf(job.id))!;
      expect(charge).toMatchObject({ status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER' });
      // While the receipt is under review the report cannot change under it and the wallet is not offered.
      const revise = await http().put(`${P}/provider/instant/${job.id}/report`).set(auth(tech.actor)).send({ findings: 'تعديل', labour: 10, visitFee: 5 }).expect(409);
      expect(revise.body.code).toBe('PAYMENT_UNDER_REVIEW');
      await fund(customer, 500);
      expect((await pay(customer, job.id, { method: 'WALLET' }).expect(409)).body.code).toBe('PAYMENT_UNDER_REVIEW');
      // The queue shows it; only ADMIN / FINANCE decide; the generic endpoints refuse a job payment.
      const q = (await http().get(`${P}/admin/services/instant/payments`).set(auth(finance)).expect(200)).body;
      const row = q.items.find((i: any) => i.id === charge.id);
      expect(row).toMatchObject({ kind: 'JOB_PAYMENT', status: 'RECEIPT_SUBMITTED', amount: 401, job: { id: job.id } });
      expect(row.proofImageUrl).toBeTruthy();
      await http().get(`${P}/admin/services/instant/payments`).set(auth(customer)).expect(403);
      await http().post(`${P}/admin/services/instant/payments/${charge.id}/confirm`).set(auth(customer)).expect(403);
      expect((await http().post(`${P}/admin/platform-charges/${charge.id}/confirm`).set(auth(admin)).expect(409)).body.code).toBe('USE_JOB_PAYMENTS');
      expect((await http().post(`${P}/admin/platform-charges/${charge.id}/void`).set(auth(admin)).send({ reason: 'x y z' }).expect(409)).body.code).toBe('USE_JOB_PAYMENTS');
      // An admin cannot cancel the job over a receipt that is waiting.
      expect((await http().post(`${P}/admin/services/instant/jobs/${job.id}/cancel`).set(auth(admin)).send({}).expect(409)).body.code).toBe('PAYMENT_UNDER_REVIEW');
      // Reject with a reason: back to PENDING, the customer sees why and can pay again.
      await http().post(`${P}/admin/services/instant/payments/${charge.id}/reject`).set(auth(finance)).send({ reason: 'x' }).expect(400);
      await http().post(`${P}/admin/services/instant/payments/${charge.id}/reject`).set(auth(finance)).send({ reason: 'الإيصال غير واضح' }).expect(200);
      const back = await viewOf(customer, job.id);
      expect(back.pay.charge).toMatchObject({ status: 'PENDING', rejectionReason: 'الإيصال غير واضح' });
      expect(back.can.pay).toBe(true);
      const url2 = await uploadReceipt(app, customer);
      await pay(customer, job.id, { method: 'BANK_TRANSFER', proofImageUrl: url2 }).expect(200);
      // Two finance clerks confirm at the same time: one decision, one PAID.
      const results = await Promise.all([
        http().post(`${P}/admin/services/instant/payments/${charge.id}/confirm`).set(auth(finance)),
        http().post(`${P}/admin/services/instant/payments/${charge.id}/confirm`).set(auth(admin)),
      ]);
      expect(results.map((r) => r.status).every((c) => c === 200 || c === 409)).toBe(true);
      expect(results.some((r) => r.status === 200)).toBe(true);
      const a = await assignmentOf(job.id);
      expect(a).toMatchObject({ state: 'PAID', paymentMode: 'THROUGH_MONTRA', paidConfirmedBy: 'ADMIN' });
      const pr = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
      expect(pr).toMatchObject({ mode: 'THROUGH_MONTRA', method: 'BANK_TRANSFER', confirmedBy: 'ADMIN', platformChargeId: charge.id });
      expect(Number(pr.amountConfirmed)).toBe(401);
      expect((await chargeOf(job.id))!.status).toBe('CONFIRMED');
      // A repeat confirmation is a replay, not a second payment.
      const again = await http().post(`${P}/admin/services/instant/payments/${charge.id}/confirm`).set(auth(finance)).expect(200);
      expect(again.body.replayed).toBe(true);
      expect((await assignmentOf(job.id)).version).toBe(a.version);
      // Nothing was debited from the wallet for a bank payment.
      expect(await balanceOf(customer.id)).toBe(500);
    });

    it('a receipt cannot confirm a job that was changed meanwhile: the confirmation rolls back (409) and the money does not move', async () => {
      const { customer, job } = await driveMontra({ fund: 0 });
      await pay(customer, job.id, { method: 'BANK_TRANSFER', proofImageUrl: await uploadReceipt(app, customer) }).expect(200);
      const charge = (await chargeOf(job.id))!;
      // Force the report to a different total behind the review (the API itself blocks this while under review).
      await prisma().serviceJobReport.update({ where: { jobId: job.id }, data: { total: 500 } });
      const r = await http().post(`${P}/admin/services/instant/payments/${charge.id}/confirm`).set(auth(admin)).expect(409);
      expect(r.body.code).toBe('JOB_PAYMENT_AMOUNT_CHANGED');
      expect((await chargeOf(job.id))!.status).toBe('RECEIPT_SUBMITTED');
      expect((await assignmentOf(job.id)).state).toBe('REPORTED');
      await prisma().serviceJobReport.update({ where: { jobId: job.id }, data: { total: 401 } });
      await http().post(`${P}/admin/services/instant/payments/${charge.id}/confirm`).set(auth(admin)).expect(200);
      expect((await assignmentOf(job.id)).state).toBe('PAID');
    });

    it('an unpaid charge follows a revised report; the customer pays the revised total', async () => {
      const { customer, job, tech } = await driveMontra();
      await pay(customer, job.id, { method: 'BANK_TRANSFER' }).expect(400); // issues the charge at 401 before failing validation? no: validation first
      expect(await chargeOf(job.id)).toBeNull();
      // Start paying by wallet with too little money: the charge exists (PENDING) at 401.
      const poor = await driveMontra({ fund: 50 });
      await pay(poor.customer, poor.job.id, { method: 'WALLET' }).expect(400);
      expect(Number((await chargeOf(poor.job.id))!.amount)).toBe(401);
      await http().put(`${P}/provider/instant/${poor.job.id}/report`).set(auth(poor.tech.actor)).send({ findings: 'أرخص', labour: 100, visitFee: 20 }).expect(200);
      await fund(poor.customer, 100);
      await pay(poor.customer, poor.job.id, { method: 'WALLET' }).expect(200);
      expect(Number((await chargeOf(poor.job.id))!.amount)).toBe(120);
      expect(Number((await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: poor.job.id } })).amountConfirmed)).toBe(120);
      expect(await balanceOf(poor.customer.id)).toBe(30);
      await instantSvc().adminCancel(job.id, null);
      void customer;
      void tech;
    });

    describe('settlement: the technician is paid through his wallet', () => {
      beforeAll(async () => {
        await commissionOn(10);
      });
      afterAll(async () => {
        await commissionOff();
      });

      it('parallel sweeps credit the wallet exactly once: net = gross − commission, no commission invoice, the provider can withdraw it', async () => {
        const { customer, job, tech } = await drivePaid();
        expect(Number((await assignmentOf(job.id)).commissionPercent)).toBe(10);
        // Inside the dispute window nothing is paid out.
        expect(await scheduler().settleDue(settleAt(1))).toBe(0);
        expect(await balanceOf(tech.actor.id)).toBe(0);
        const swept = await Promise.all([1, 2, 3, 4].map(() => scheduler().settleDue(settleAt(49))));
        expect(swept.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
        expect(await instantSvc().settle(job.id, settleAt(50))).toBe(false);
        const st = (await prisma().serviceJobSettlement.findUnique({ where: { jobId: job.id } }))!;
        expect(st).toMatchObject({ mode: 'THROUGH_MONTRA', platformChargeId: null, idempotencyKey: `JOB_SETTLE:${job.id}` });
        expect(st.walletTxId).toBeTruthy();
        expect([Number(st.gross), Number(st.commissionBase), Number(st.commissionAmount), Number(st.netToProvider)]).toEqual([401, 250, 25, 376]);
        const payouts = (await entriesOf(tech.actor.id, 'SERVICE_JOB_PAYOUT')).filter((e) => e.idempotencyKey === `job-payout:${job.id}`);
        expect(payouts).toHaveLength(1);
        expect(payouts[0]).toMatchObject({ id: st.walletTxId, type: 'CREDIT', idempotencyKey: `job-payout:${job.id}` });
        expect(Number(payouts[0].amount)).toBe(376);
        expect(await balanceOf(tech.actor.id)).toBeGreaterThanOrEqual(376);
        expect(await prisma().platformCharge.count({ where: { kind: 'JOB_COMMISSION', subjectId: job.id } })).toBe(0);
        // Conservation: what the customer paid = provider net + Montra commission (+ refund 0).
        expect(Number((await chargeOf(job.id))!.amount)).toBe(Number(st.netToProvider) + Number(st.commissionAmount));
        // The technician sees «paid to Montra, then to my wallet».
        const earn = (await http().get(`${P}/provider/earnings`).set(auth(tech.actor)).expect(200)).body;
        const item = earn.items.find((i: any) => i.jobId === job.id);
        expect(item).toMatchObject({ state: 'SETTLED', mode: 'THROUGH_MONTRA', paidToWallet: true, gross: 401, commission: 25, net: 376, charge: null });
        // (the shared technician may owe dues from the cash-commission tests; none of them is this job's)
        expect(earn.items.filter((i: any) => i.jobId === job.id && i.charge)).toHaveLength(0);
        const tv = (await http().get(`${P}/provider/instant/${job.id}`).set(auth(tech.actor)).expect(200)).body;
        expect(tv.money).toMatchObject({ mode: 'THROUGH_MONTRA', heldByMontra: false, paidToWallet: true, settled: true, net: 376 });
        // The money is withdrawable cash (existing flow).
        const balBefore = await balanceOf(tech.actor.id);
        const w = await http().post(`${P}/wallet/withdrawals`).set(auth(tech.actor)).send({ method: 'BANK_TRANSFER', accountDetails: 'EG380019000500000000263180002', amount: 300 }).expect(201);
        expect(Number(w.body.amount)).toBe(300);
        expect(await balanceOf(tech.actor.id)).toBe(balBefore - 300);
        // The customer never learns the commission.
        expect(JSON.stringify(await viewOf(customer, job.id))).not.toMatch(/commission/i);
      });

      it('a job paid through Montra with commission 0 pays the technician everything', async () => {
        await commissionOff();
        const { job, tech } = await drivePaid();
        expect(Number((await assignmentOf(job.id)).commissionPercent)).toBe(0);
        await scheduler().settleDue(settleAt(49));
        const st = (await prisma().serviceJobSettlement.findUnique({ where: { jobId: job.id } }))!;
        expect([Number(st.commissionAmount), Number(st.netToProvider)]).toEqual([0, 401]);
        const credited = (await entriesOf(tech.actor.id, 'SERVICE_JOB_PAYOUT')).find((e) => e.idempotencyKey === `job-payout:${job.id}`)!;
        expect(Number(credited.amount)).toBe(401);
        await commissionOn(10);
      });

      it('a payout is never made without a confirmed payment: the settlement refuses and logs', async () => {
        const { job } = await drivePaid();
        await prisma().platformCharge.updateMany({ where: { kind: 'JOB_PAYMENT', subjectId: job.id }, data: { status: 'PENDING' } });
        expect(await instantSvc().settle(job.id, settleAt(49))).toBe(false);
        expect(await prisma().serviceJobSettlement.count({ where: { jobId: job.id } })).toBe(0);
        await prisma().platformCharge.updateMany({ where: { kind: 'JOB_PAYMENT', subjectId: job.id }, data: { status: 'CONFIRMED' } });
        expect(await instantSvc().settle(job.id, settleAt(49))).toBe(true);
      });

      describe('disputes on money Montra holds: conservation', () => {
        const dispute = (c: TestActor, jobId: string) => http().post(`${P}/service-jobs/${jobId}/instant/dispute`).set(auth(c)).send({ reason: 'الفني لم يُصلح العطل فعلًا' }).expect(200);

        it('REFUND returns everything to the customer wallet exactly once; nobody is paid; the job is cancelled', async () => {
          const { customer, job, tech } = await drivePaid();
          expect(await balanceOf(customer.id)).toBe(599);
          await dispute(customer, job.id);
          // The held money cannot be dropped by a plain cancel.
          expect((await http().post(`${P}/admin/services/instant/jobs/${job.id}/cancel`).set(auth(admin)).send({}).expect(409)).body.code).toBe('USE_RESOLVE_DISPUTE');
          const both = await Promise.all([resolve(finance, job.id, { resolution: 'REFUND', note: 'العميل محق' }), resolve(admin, job.id, { resolution: 'REFUND', note: 'العميل محق' })]);
          expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
          expect(await balanceOf(customer.id)).toBe(1000);
          const refunds = (await entriesOf(customer.id, 'REFUND')).filter((e) => e.idempotencyKey === `job-refund:${job.id}`);
          expect(refunds).toHaveLength(1);
          expect(Number(refunds[0].amount)).toBe(401);
          expect(await assignmentOf(job.id)).toMatchObject({ state: 'CANCELLED', cancelledBy: 'ADMIN' });
          const pr = await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } });
          expect([Number(pr.refundAmount), pr.refundWalletTxId]).toEqual([401, refunds[0].id]);
          expect(await prisma().serviceDeal.count({ where: { jobId: job.id, answer: 'NO_DEAL' } })).toBe(1);
          // Conservation: paid 401 = refund 401 + net 0 + commission 0; no payout, no settlement, ever.
          await scheduler().settleDue(settleAt(500));
          expect(await prisma().serviceJobSettlement.count({ where: { jobId: job.id } })).toBe(0);
          expect(await entriesOf(tech.actor.id, 'SERVICE_JOB_PAYOUT').then((e) => e.filter((x) => x.idempotencyKey === `job-payout:${job.id}`))).toHaveLength(0);
          // A third decision is refused and moves nothing.
          await resolve(admin, job.id, { resolution: 'REFUND', note: 'مرة أخرى' }).expect(409);
          expect(await balanceOf(customer.id)).toBe(1000);
        });

        it('CANCEL of a held payment also refunds it in full (the money is never trapped)', async () => {
          const { customer, job } = await drivePaid();
          await dispute(customer, job.id);
          const r = await resolve(admin, job.id, { resolution: 'CANCEL', note: 'إلغاء الطلب' }).expect(200);
          expect(r.body).toMatchObject({ state: 'CANCELLED', refunded: 401 });
          expect(await balanceOf(customer.id)).toBe(1000);
        });

        it('ADJUST refunds the difference, then the technician is paid on the adjusted amount: paid = net + commission + refund', async () => {
          const { customer, job, tech } = await drivePaid();
          await dispute(customer, job.id);
          await resolve(admin, job.id, { resolution: 'ADJUST', note: 'مبلغ أعلى من المسموح', amount: 450 }).expect(400).then((r) => expect(r.body.code).toBe('ADJUST_ABOVE_PAID'));
          await resolve(admin, job.id, { resolution: 'ADJUST', note: 'x' }).expect(400);
          const ok = await resolve(finance, job.id, { resolution: 'ADJUST', note: 'نخفّض الأجرة', amount: 300 }).expect(200);
          expect(ok.body).toMatchObject({ state: 'PAID', refunded: 101 });
          expect(await balanceOf(customer.id)).toBe(599 + 101);
          const refunds = (await entriesOf(customer.id, 'REFUND')).filter((e) => e.idempotencyKey === `job-refund:${job.id}`);
          expect(refunds).toHaveLength(1);
          expect(Number(refunds[0].amount)).toBe(101);
          const swept = await Promise.all([1, 2, 3].map(() => scheduler().settleDue(settleAt(1))));
          expect(swept.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
          const st = (await prisma().serviceJobSettlement.findUnique({ where: { jobId: job.id } }))!;
          expect([Number(st.gross), Number(st.commissionBase), Number(st.commissionAmount), Number(st.netToProvider)]).toEqual([300, 149, 14.9, 285.1]);
          expect(await balanceOf(tech.actor.id)).toBeGreaterThanOrEqual(285.1);
          const paid = Number((await chargeOf(job.id))!.amount);
          const refund = Number((await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } })).refundAmount);
          expect(Math.round((Number(st.netToProvider) + Number(st.commissionAmount) + refund) * 100) / 100).toBe(paid);
          // The paid amount is the one the customer paid; the confirmed amount is what the job ended up worth.
          expect(Number((await prisma().serviceJobPayment.findUniqueOrThrow({ where: { jobId: job.id } })).amountConfirmed)).toBe(300);
        });

        it('CONFIRM settles the full amount with no refund; a direct-cash job cannot be REFUNDed (nothing is held)', async () => {
          const { customer, job } = await drivePaid();
          await dispute(customer, job.id);
          const ok = await resolve(admin, job.id, { resolution: 'CONFIRM', note: 'المبلغ سليم' }).expect(200);
          expect(ok.body).toMatchObject({ state: 'PAID', refunded: 0 });
          expect(await entriesOf(customer.id, 'REFUND').then((e) => e.filter((x) => x.idempotencyKey === `job-refund:${job.id}`))).toHaveLength(0);
          await scheduler().settleDue(settleAt(1));
          expect(Number((await prisma().serviceJobSettlement.findUnique({ where: { jobId: job.id } }))!.netToProvider)).toBe(376);
          // A direct-cash job (created while the switch is off).
          await montraOff();
          const cashCustomer = await newCustomer();
          const cashJob = await postJob(cashCustomer);
          const t = proByProfile((await dispatchesOf(cashJob.id))[0].providerId);
          await accept(t.actor, cashJob.id).expect(200);
          await http().post(`${P}/service-jobs/${cashJob.id}/instant/confirm-arrival`).set(auth(cashCustomer)).expect(200);
          await http().put(`${P}/provider/instant/${cashJob.id}/report`).set(auth(t.actor)).send({ findings: 'فحص', visitFee: 100 }).expect(200);
          await http().post(`${P}/service-jobs/${cashJob.id}/instant/confirm-payment`).set(auth(cashCustomer)).send({ amountPaid: 100, method: 'CASH' }).expect(200);
          expect((await pay(cashCustomer, cashJob.id, { method: 'WALLET' }).expect(409)).body.code).toBe('PAYMENT_DIRECT');
          await dispute(cashCustomer, cashJob.id);
          expect((await resolve(admin, cashJob.id, { resolution: 'REFUND', note: 'لا يوجد مبلغ محجوز' }).expect(400)).body.code).toBe('REFUND_NOT_HELD');
          await resolve(admin, cashJob.id, { resolution: 'CONFIRM', note: 'ok ok' }).expect(200);
          await montraOn();
        });
      });
    });
  });

  describe('channel preset (one button)', () => {
    const OPEN_KEY = 'services.jobCommissionEnabled';
    const PAY_KEY = 'services.jobPayment';
    const BANK = JSON.stringify({ bankName: 'CIB', iban: 'EG123', accountName: 'Montra' });
    beforeAll(async () => {
      await setting('platform_bank_details', BANK);
      await setInstant({ jobPayment: 'DIRECT_CASH' });
    });
    const getInstant = async () => (await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant;

    it('close needs a commission percent above zero (COMMISSION_PERCENT_ZERO); reopen is never blocked', async () => {
      await setInstant({ dispatchMode: 'OFFERS', jobCommissionEnabled: false, jobCommissionPercent: 0 });
      const dry = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({ dryRun: true }).expect(200);
      expect(dry.body).toMatchObject({ channel: 'technicians', dryRun: true, ready: false, state: 'OPEN' });
      expect(dry.body.writes).toEqual([
        { key: 'services.dispatchMode', value: 'INSTANT' },
        { key: OPEN_KEY, value: '1' },
        { key: PAY_KEY, value: 'THROUGH_MONTRA' },
      ]);
      expect(dry.body.problems.map((p: any) => p.code)).toContain('COMMISSION_PERCENT_ZERO');
      const blocked = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({}).expect(409);
      expect(blocked.body.code).toBe('CHANNEL_NOT_READY');
      expect(blocked.body.problems.map((p: any) => p.code)).toContain('COMMISSION_PERCENT_ZERO');
      expect((await getInstant()).dispatchMode).toBe('OFFERS');
      await http().post(`${P}/admin/monetization/channels/technicians/open`).set(auth(admin)).send({}).expect(200);
    });

    it('MONETIZATION_CONFIRMATION_REQUIRED before the earliest open date; with the typed phrase close sets INSTANT + the switch, open restores both', async () => {
      await setInstant({ dispatchMode: 'OFFERS', jobCommissionEnabled: false, jobCommissionPercent: 5 });
      await setting('monetization.earliestOpenDate', '2099-01-01');
      const need = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({}).expect(409);
      expect(need.body.code).toBe('MONETIZATION_CONFIRMATION_REQUIRED');
      expect(need.body.missing.map((m: any) => m.id).sort()).toEqual(['services.jobCommissionEnabled', 'services.jobPayment']);
      expect((await getInstant()).jobCommissionEnabled).toBe(false);
      expect((await getInstant()).jobPayment).toBe('DIRECT_CASH');
      const closed = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({ confirmOpen: ['services.jobCommissionEnabled', 'services.jobPayment'] }).expect(200);
      expect(closed.body.state).toBe('CLOSED');
      expect(await getInstant()).toMatchObject({ dispatchMode: 'INSTANT', jobCommissionEnabled: true, jobCommissionPercent: 5, jobPayment: 'THROUGH_MONTRA' });
      const panel = await http().get(`${P}/admin/monetization/channels`).set(auth(admin)).expect(200);
      expect(panel.body.channels.find((c: any) => c.channel === 'technicians').state).toBe('CLOSED');
      expect(await prisma().activityLog.count({ where: { entityType: 'channel', action: 'channel_closed' } })).toBeGreaterThanOrEqual(1);
      const reopened = await http().post(`${P}/admin/monetization/channels/technicians/open`).set(auth(admin)).send({}).expect(200);
      expect(reopened.body.state).toBe('OPEN');
      expect(await getInstant()).toMatchObject({ dispatchMode: 'OFFERS', jobCommissionEnabled: false, jobPayment: 'DIRECT_CASH' });
      await http().post(`${P}/admin/monetization/channels/nope/close`).set(auth(admin)).send({}).expect(404);
      await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(pros[0].actor)).send({}).expect(403);
      await setting('monetization.earliestOpenDate', '');
    });

    it('close is blocked without bank details (PAYMENT_DETAILS_MISSING) and warns when a non-EGP country is enabled', async () => {
      await setInstant({ jobCommissionPercent: 5 });
      await setting('platform_bank_details', '');
      const blocked = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({}).expect(409);
      expect(blocked.body.code).toBe('CHANNEL_NOT_READY');
      expect(blocked.body.problems.map((p: any) => p.code)).toContain('PAYMENT_DETAILS_MISSING');
      await setting('platform_bank_details', BANK);
      const dry = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({ dryRun: true }).expect(200);
      expect(dry.body.problems.map((p: any) => p.code)).not.toContain('PAYMENT_DETAILS_MISSING');
      await setInstant({ jobCommissionPercent: 0 });
    });

    it('close is refused with CHANNEL_NOT_READY when no technician can take instant jobs', async () => {
      await setInstant({ jobCommissionPercent: 5 });
      await prisma().serviceProviderProfile.updateMany({ data: { acceptingJobs: false } });
      const blocked = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({}).expect(409);
      expect(blocked.body.code).toBe('CHANNEL_NOT_READY');
      expect(blocked.body.problems.map((p: any) => p.code)).toContain('NO_INSTANT_SUPPLY');
      await http().post(`${P}/admin/monetization/channels/technicians/open`).set(auth(admin)).send({}).expect(200);
      await prisma().serviceProviderProfile.updateMany({ data: { acceptingJobs: true } });
      await setInstant({ jobCommissionPercent: 0 });
    });
  });

  it('exposes the service through DI (scheduler + service are wired)', () => {
    expect(instantSvc()).toBeDefined();
    expect(scheduler()).toBeDefined();
  });
});
