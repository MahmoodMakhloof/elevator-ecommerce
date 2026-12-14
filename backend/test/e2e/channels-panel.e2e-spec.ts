import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { UserThrottleGuard } from '../../src/common/throttle/user-throttle.guard';

const P = '/api/v1';
const BANK = JSON.stringify({ bankName: 'CIB', iban: 'EG123', accountName: 'Montra' });

/**
 * «لوحة القنوات» (admin): GET aggregation shape, CHANNEL_NOT_READY, the typed-phrase flow
 * before the earliest open date, and OPEN -> CLOSED -> OPEN round trips (with activity-log rows)
 * for every channel.
 */
describe('Channels control panel (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;
  let throttleSpy: jest.SpyInstance;
  const http = () => request(app.getHttpServer());
  const prisma = () => getPrisma(app);
  const setting = (key: string, value: string) => prisma().systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  const stored = async (key: string) => (await prisma().systemSetting.findUnique({ where: { key } }))?.value ?? null;
  const panel = async () => (await http().get(`${P}/admin/monetization/channels`).set(auth(admin)).expect(200)).body;
  const channelOf = async (name: string) => (await panel()).channels.find((c: any) => c.channel === name);
  const close = (name: string, body: Record<string, unknown> = {}) => http().post(`${P}/admin/monetization/channels/${name}/close`).set(auth(admin)).send(body);
  const open = (name: string, body: Record<string, unknown> = {}) => http().post(`${P}/admin/monetization/channels/${name}/open`).set(auth(admin)).send(body);

  /** What each channel needs before it can be closed (its «config beforehand»). */
  const READY: Record<string, Array<[string, string]>> = {
    technicians: [['services.jobCommissionPercent', '5'], ['platform_bank_details', BANK]],
    openMarket: [['market.managed.closeCommissionPercent', '2'], ['platform_bank_details', BANK]],
    used: [['usedMarket.featuredPrice', '50'], ['usedMarket.featuredDays', '7']],
    tenders: [['tenders.closeEntryFee', '25']],
    contracts: [['providers.contractCommissionPercent', '5']],
    providerSubscription: [['providers.subscriptionPrices', '{"EG":300}']],
  };
  const CHANNELS = Object.keys(READY);

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(prisma());
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    throttleSpy = jest.spyOn(UserThrottleGuard.prototype, 'canActivate').mockResolvedValue(true);
    const cat = await prisma().serviceCategory.create({ data: { slug: 'repair', nameAr: 'إصلاح', nameEn: 'Repairs' } });
    const pro = await createActor(app, 'CUSTOMER', { proType: 'TECHNICIAN', proVerifiedAt: new Date() });
    await prisma().serviceProviderProfile.create({
      data: { userId: pro.id, kind: 'TECHNICIAN', displayName: 'فني', countryCode: 'EG', coversWholeCountry: true, services: { create: [{ categoryId: cat.id }] } },
    });
    await setting('monetization.earliestOpenDate', '');
  });

  afterAll(async () => {
    throttleSpy.mockRestore();
    await app.close();
  });

  it('GET lists every channel: state, switches (current/open/closed), config with metadata, close dry run; everything ships OPEN', async () => {
    const body = await panel();
    expect(body.channels.map((c: any) => c.channel)).toEqual(['technicians', 'openMarket', 'used', 'tenders', 'contracts', 'providerSubscription']);
    expect(body.withoutPaidMode.map((c: any) => c.channel)).toEqual(expect.arrayContaining(['cabin', 'store']));
    for (const c of body.channels) {
      expect(c).toMatchObject({ labelAr: expect.any(String), labelEn: expect.any(String), state: 'OPEN' });
      for (const s of c.switches) {
        expect(s).toMatchObject({ key: expect.any(String), labelAr: expect.any(String), type: expect.any(String), atOpen: true });
        if (s.open !== s.closed) expect(s.atClosed).toBe(false);
        expect(s).toHaveProperty('current');
        expect(s).toHaveProperty('open');
        expect(s).toHaveProperty('closed');
      }
      expect(c.config.length).toBeGreaterThan(0);
      for (const f of c.config) expect(f).toMatchObject({ key: expect.any(String), labelAr: expect.any(String), labelEn: expect.any(String), type: expect.any(String), value: expect.anything() });
      expect(c.closeCheck).toMatchObject({ ready: false, confirmationRequired: expect.any(Boolean), phrases: expect.any(Array), problems: expect.any(Array), warnings: expect.any(Array) });
      // contracts ships a 5 % commission default, so it has nothing blocking; the rest need config first.
      if (c.channel !== 'contracts') expect(c.closeCheck.problems.length).toBeGreaterThan(0);
      for (const p of c.closeCheck.problems) expect(p).toMatchObject({ code: expect.any(String), severity: expect.stringMatching(/BLOCK|WARN/), messageAr: expect.any(String), messageEn: expect.any(String) });
    }
    const used = body.channels.find((c: any) => c.channel === 'used');
    expect(used.switches[0]).toMatchObject({ key: 'usedMarket.featuredEnabled', open: '0', closed: '1', profitSwitch: true });
    const tenders = body.channels.find((c: any) => c.channel === 'tenders');
    expect(tenders.switches.map((s: any) => s.key)).toEqual(['tenders.entryFee']);
    expect(tenders.switches[0].closedFromConfig).toBe('tenders.closeEntryFee');
    const sub = body.channels.find((c: any) => c.channel === 'providerSubscription');
    expect(sub.config.find((f: any) => f.key === 'providers.subscriptionPrices').adminHref).toBeTruthy();
  });

  it('non-admin gets 403, unauthenticated 401, unknown channel 404', async () => {
    await http().get(`${P}/admin/monetization/channels`).set(auth(customer)).expect(403);
    await http().get(`${P}/admin/monetization/channels`).expect(401);
    await close('used').set(auth(customer)).expect(403);
    await open('used').set(auth(customer)).expect(403);
    await close('nope').expect(404);
  });

  it('close is refused with 409 CHANNEL_NOT_READY (problems listed) and nothing is written', async () => {
    await setting('providers.contractCommissionPercent', '0');
    for (const name of CHANNELS) {
      const res = await close(name).expect(409);
      expect(res.body.code).toBe('CHANNEL_NOT_READY');
      expect(res.body.problems.length).toBeGreaterThan(0);
      expect((await channelOf(name)).state).toBe('OPEN');
    }
    expect(await prisma().activityLog.count({ where: { entityType: 'channel' } })).toBe(0);
  });

  it('before the earliest open date a close needs typed phrases (listed by GET and by the dry run), then goes through', async () => {
    for (const [k, v] of READY.contracts) await setting(k, v);
    await setting('monetization.earliestOpenDate', '2099-01-01');
    const c = await channelOf('contracts');
    expect(c.closeCheck).toMatchObject({ ready: false, confirmationRequired: true });
    expect(c.closeCheck.problems.filter((p: any) => p.severity === 'BLOCK')).toEqual([]);
    expect(c.closeCheck.phrases).toEqual(['providers.contractBilling']);
    const dry = await close('contracts', { dryRun: true }).expect(200);
    expect(dry.body).toMatchObject({ dryRun: true, ready: false });
    expect(dry.body.confirmation.code).toBe('MONETIZATION_CONFIRMATION_REQUIRED');
    expect(await stored('providers.contractBilling')).toBeNull();
    const need = await close('contracts').expect(409);
    expect(need.body.code).toBe('MONETIZATION_CONFIRMATION_REQUIRED');
    expect(need.body.missing.map((m: any) => m.phrase)).toEqual(['providers.contractBilling']);
    expect((await channelOf('contracts')).state).toBe('OPEN');
    const ok = await close('contracts', { confirmOpen: c.closeCheck.phrases }).expect(200);
    expect(ok.body.state).toBe('CLOSED');
    await open('contracts').expect(200);
    await setting('monetization.earliestOpenDate', '');
  });

  it('every channel round-trips OPEN -> CLOSED -> OPEN, in one batch, with channel_closed / channel_reopened rows', async () => {
    for (const name of CHANNELS) {
      for (const [k, v] of READY[name]) await setting(k, v);
      const before = await channelOf(name);
      expect(before.state).toBe('OPEN');
      expect(before.closeCheck.problems.filter((p: any) => p.severity === 'BLOCK')).toEqual([]);
      // No KPI data in an empty test DB: the guard asks for the listed phrases; sending them is the panel's confirm step.
      const closed = await close(name, { confirmOpen: before.closeCheck.phrases }).expect(200);
      expect(closed.body.state).toBe('CLOSED');
      const mid = await channelOf(name);
      expect(mid.state).toBe('CLOSED');
      expect(mid.closeCheck).toBeNull();
      for (const s of mid.switches) expect(s.atClosed).toBe(true);
      const reopened = await open(name).expect(200);
      expect(reopened.body.state).toBe('OPEN');
      expect((await channelOf(name)).state).toBe('OPEN');
      const rows = await prisma().activityLog.findMany({ where: { entityType: 'channel', entityId: name }, orderBy: { createdAt: 'asc' } });
      // (contracts was already closed and reopened once by the phrase test above)
      const last = rows.slice(-2);
      expect(last.map((r) => r.action)).toEqual(['channel_closed', 'channel_reopened']);
      expect(last[0].userId).toBe(admin.id);
      expect((last[0].metadata as any).writes.length).toBe(before.switches.length);
    }
  });

  it('tenders close never touches the creation fee; the entry fee comes from the config key', async () => {
    await setting('tenders.creationFee', '0');
    const c = await channelOf('tenders');
    await close('tenders', { confirmOpen: c.closeCheck.phrases }).expect(200);
    expect(await stored('tenders.entryFee')).toBe('25');
    expect(await stored('tenders.creationFee')).toBe('0');
    await open('tenders').expect(200);
    expect(await stored('tenders.entryFee')).toBe('0');
  });

  it('a partial state is reported as PARTIAL and reopen restores the open values', async () => {
    await setting('services.dispatchMode', 'INSTANT');
    expect((await channelOf('technicians')).state).toBe('PARTIAL');
    await open('technicians').expect(200);
    expect((await channelOf('technicians')).state).toBe('OPEN');
  });
});
