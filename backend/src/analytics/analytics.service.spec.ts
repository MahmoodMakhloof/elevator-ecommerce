import { BadRequestException } from '@nestjs/common';
import { AnalyticsService, parseAnalyticsSettings } from './analytics.service';
import { setAnalyticsSink, track } from './track';

const NOW = new Date('2026-12-03T12:00:00Z');

function makePrisma(settings: Record<string, string> = {}) {
  return {
    systemSetting: { findMany: jest.fn().mockResolvedValue(Object.entries(settings).map(([key, value]) => ({ key, value }))) },
    analyticsEvent: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    $executeRaw: jest.fn().mockResolvedValue(0),
  };
}
const cronLock = { withLock: jest.fn((_n: string, _t: number, fn: () => Promise<unknown>) => fn()) };

describe('analytics settings', () => {
  it('defaults to on with 395 days and clamps the retention', () => {
    expect(parseAnalyticsSettings({})).toEqual({ enabled: true, retentionDays: 395 });
    expect(parseAnalyticsSettings({ 'analytics.enabled': '0', 'analytics.retentionDays': '10' })).toEqual({ enabled: false, retentionDays: 395 });
    expect(parseAnalyticsSettings({ 'analytics.retentionDays': '99999' }).retentionDays).toBe(1825);
    expect(parseAnalyticsSettings({ 'analytics.retentionDays': '90' }).retentionDays).toBe(90);
  });
});

describe('AnalyticsService.ingest', () => {
  it('stores valid client events with the session user, never a user id from the body', async () => {
    const prisma = makePrisma();
    const svc = new AnalyticsService(prisma as any, cronLock as any);
    const r = await svc.ingest(
      {
        surface: 'CUSTOMER_APP',
        anonymousId: 'a1b2c3d4e5f6',
        countryCode: 'eg',
        events: [
          { name: 'screen_view', occurredAt: NOW.toISOString(), props: { screen: '/request/3f2a8c1e-1111-4222-8333-944455556666', userId: 'spoof' } },
          { name: 'deal.answered', props: { market: 'OPEN', outcome: 'BOUGHT' } },
          { name: 'nope' },
        ],
      },
      'user-1',
      NOW,
    );
    expect(r).toEqual({ accepted: 1, rejected: 2, reasons: { SOURCE_NOT_ALLOWED: 1, UNKNOWN_EVENT: 1 } });
    const rows = prisma.analyticsEvent.createMany.mock.calls[0][0].data;
    expect(rows).toEqual([
      { name: 'screen_view', occurredAt: NOW, userId: 'user-1', anonymousId: 'a1b2c3d4e5f6', surface: 'CUSTOMER_APP', countryCode: 'EG', props: { screen: '/request/:id' } },
    ]);
  });

  it('refuses the SERVER surface and oversize batches', async () => {
    const svc = new AnalyticsService(makePrisma() as any, cronLock as any);
    await expect(svc.ingest({ surface: 'SERVER', events: [] }, null, NOW)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.ingest({ surface: 'WEB_CLIENT', events: Array.from({ length: 51 }, () => ({ name: 'app_opened' })) }, null, NOW)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('a crawler is not a visitor: nothing is recorded, and it is told so politely', async () => {
    const prisma = makePrisma();
    const svc = new AnalyticsService(prisma as any, cronLock as any);
    const body = { surface: 'WEB_CLIENT', events: [{ name: 'app_opened' }] };
    expect(await svc.ingest(body, null, NOW, 'Mozilla/5.0 (compatible; Googlebot/2.1)')).toEqual({ accepted: 0, rejected: 0, bot: true });
    expect(prisma.analyticsEvent.createMany).not.toHaveBeenCalled();
    expect(await svc.ingest(body, null, NOW, 'Mozilla/5.0 (iPhone) Safari/604.1')).toMatchObject({ accepted: 1 });
  });

  it('records nothing when tracking is switched off in settings', async () => {
    const prisma = makePrisma({ 'analytics.enabled': '0' });
    const svc = new AnalyticsService(prisma as any, cronLock as any);
    expect(await svc.ingest({ surface: 'WEB_CLIENT', events: [{ name: 'app_opened' }] }, null, NOW)).toEqual({ accepted: 0, rejected: 0, disabled: true });
    expect(prisma.analyticsEvent.createMany).not.toHaveBeenCalled();
  });
});

describe('server events (track helper)', () => {
  afterEach(() => setAnalyticsSink(null));

  it('is a no-op without a sink and never throws', () => {
    expect(() => track('market.request_posted', { props: { requestId: 'PR-1' } })).not.toThrow();
    setAnalyticsSink(() => {
      throw new Error('boom');
    });
    expect(() => track('market.request_posted', {})).not.toThrow();
  });

  it('buffers catalogue-checked server events and writes them in one batch', async () => {
    const prisma = makePrisma();
    const svc = new AnalyticsService(prisma as any, cronLock as any);
    svc.onModuleInit();
    track('market.offer_sent', { userId: 'u1', countryCode: 'sa', props: { requestId: 'PR-1', offerId: 'OF-1', optionCount: 2, phone: '0100' } });
    track('deal.answered', { props: { market: 'OPEN', outcome: 'BOUGHT', hasAmount: true, refId: 'PR-1' } });
    await svc.flush();
    const rows = prisma.analyticsEvent.createMany.mock.calls[0][0].data;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: 'market.offer_sent', surface: 'SERVER', userId: 'u1', countryCode: 'SA', props: { requestId: 'PR-1', offerId: 'OF-1', optionCount: 2 } });
    expect(rows[0].props.phone).toBeUndefined();
    await svc.onModuleDestroy();
  });

  it('swallows a failed write (the request already succeeded)', async () => {
    const prisma = makePrisma();
    prisma.analyticsEvent.createMany.mockRejectedValueOnce(new Error('db down'));
    const svc = new AnalyticsService(prisma as any, cronLock as any);
    svc.enqueueServer('used.listing_posted', { props: { listingId: 'UL-1' } }, NOW);
    await expect(svc.flush()).resolves.toBeUndefined();
  });
});

describe('retention', () => {
  it('deletes events older than the retention in chunks', async () => {
    const prisma = makePrisma({ 'analytics.retentionDays': '30' });
    prisma.$executeRaw.mockResolvedValueOnce(10_000).mockResolvedValueOnce(5);
    const svc = new AnalyticsService(prisma as any, cronLock as any);
    expect(await svc.prune(NOW)).toBe(10_005);
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
  });
});
