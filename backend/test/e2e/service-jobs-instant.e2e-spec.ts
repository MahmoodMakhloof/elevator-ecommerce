import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { InstantJobsScheduler } from '../../src/service-jobs/instant/instant-jobs.scheduler';
import { InstantJobsService } from '../../src/service-jobs/instant/instant-jobs.service';

const P = '/api/v1';

/**
 * «فني فوري» (INSTANT dispatch, PR1): OFFERS regression, the cash happy path
 * to PAID, first-accept-wins, PROVIDER_BUSY, waves → FELL_BACK / EXPIRED,
 * technician cancel re-dispatch, mode flips mid-flight, the channel preset.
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
      expect(s.body.instant).toMatchObject({ dispatchMode: 'OFFERS', waveSize: 3, maxWaves: 5, acceptWindowSeconds: 120, fallbackToOffers: true });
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
      expect(raw).not.toMatch(/commission|paymentMode|noShowNudgedAt|cancelledBy/i);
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

  describe('channel preset (one button)', () => {
    it('dry run changes nothing; close sets INSTANT, open restores OFFERS; unknown channel 404', async () => {
      await setInstant({ dispatchMode: 'OFFERS' });
      const dry = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({ dryRun: true }).expect(200);
      expect(dry.body).toMatchObject({ channel: 'technicians', dryRun: true, ready: true, state: 'OPEN', writes: [{ key: 'services.dispatchMode', value: 'INSTANT' }] });
      expect((await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant.dispatchMode).toBe('OFFERS');
      const closed = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({}).expect(200);
      expect(closed.body.state).toBe('CLOSED');
      expect((await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant.dispatchMode).toBe('INSTANT');
      const panel = await http().get(`${P}/admin/monetization/channels`).set(auth(admin)).expect(200);
      expect(panel.body.channels.find((c: any) => c.channel === 'technicians').state).toBe('CLOSED');
      expect(await prisma().activityLog.count({ where: { entityType: 'channel', action: 'channel_closed' } })).toBe(1);
      const reopened = await http().post(`${P}/admin/monetization/channels/technicians/open`).set(auth(admin)).send({}).expect(200);
      expect(reopened.body.state).toBe('OPEN');
      expect((await http().get(`${P}/admin/services/settings`).set(auth(admin)).expect(200)).body.instant.dispatchMode).toBe('OFFERS');
      await http().post(`${P}/admin/monetization/channels/nope/close`).set(auth(admin)).send({}).expect(404);
      await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(pros[0].actor)).send({}).expect(403);
    });

    it('close is refused with CHANNEL_NOT_READY when no technician can take instant jobs; reopen is never blocked', async () => {
      await prisma().serviceProviderProfile.updateMany({ data: { acceptingJobs: false } });
      const blocked = await http().post(`${P}/admin/monetization/channels/technicians/close`).set(auth(admin)).send({}).expect(409);
      expect(blocked.body.code).toBe('CHANNEL_NOT_READY');
      expect(blocked.body.problems[0].code).toBe('NO_INSTANT_SUPPLY');
      await http().post(`${P}/admin/monetization/channels/technicians/open`).set(auth(admin)).send({}).expect(200);
      await prisma().serviceProviderProfile.updateMany({ data: { acceptingJobs: true } });
    });
  });

  it('exposes the service through DI (scheduler + service are wired)', () => {
    expect(instantSvc()).toBeDefined();
    expect(scheduler()).toBeDefined();
  });
});
