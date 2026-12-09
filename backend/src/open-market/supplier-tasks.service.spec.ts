import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { resetMarketSettingsCache } from './market-settings';
import { SupplierTasksService } from './supplier-tasks.service';

const NOW = new Date('2026-12-10T12:00:00Z');
const CAT = '1f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b01';
const REG = '2f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b02';
const TASK = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b03';
const TRADER = '4f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b04';

type Req = { id: string; title: string; offers: number; reveal?: boolean; status?: string; regionId?: string | null; countryCode?: string; at?: string };

function build(o: { requests?: Req[]; bought?: string[]; tasks?: any[]; settings?: Record<string, string>; trader?: any; open?: Array<{ id: string }>; task?: any; admin?: any } = {}) {
  resetMarketSettingsCache();
  const rows = Object.entries(o.settings ?? {}).map(([key, value]) => ({ key, value }));
  const requests = (o.requests ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    countryCode: r.countryCode ?? 'EG',
    categoryId: CAT,
    regionId: r.regionId === undefined ? REG : r.regionId,
    createdAt: new Date(r.at ?? '2026-12-05T10:00:00Z'),
    _count: { offers: r.offers },
    offers: r.offers ? [{ reveals: r.reveal ? [{ id: 'x' }] : [] }] : [],
  }));
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => rows) },
    partRequest: { findMany: jest.fn(async (q: any) => (q.select?.title ? requests : o.open ?? [])), count: jest.fn(async () => 3) },
    marketDeal: { findMany: jest.fn(async () => (o.bought ?? []).map((requestId) => ({ requestId }))) },
    category: { findMany: jest.fn(async () => [{ id: CAT, name: 'Motor', nameAr: 'ماكينة' }]) },
    region: { findMany: jest.fn(async () => [{ id: REG, nameAr: 'الجيزة', nameEn: 'Giza' }]) },
    supplierTask: {
      findMany: jest.fn(async () => o.tasks ?? []),
      findFirst: jest.fn(async () => (o.tasks ?? []).find((t) => ['OPEN', 'IN_PROGRESS'].includes(t.status)) ?? null),
      findUnique: jest.fn(async () => (o.task === undefined ? { id: TASK, status: 'OPEN', countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: 'ماكينه مونتناري' } : o.task)),
      create: jest.fn(async ({ data }: any) => ({ id: TASK, ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: TASK, ...data })),
    },
    traderProfile: {
      findUnique: jest.fn(async () => (o.trader === undefined ? { id: TRADER, userId: 'tu', isActive: true, countryCode: 'EG', servedCountries: [] } : o.trader)),
      findMany: jest.fn(async () => []),
    },
    user: { findFirst: jest.fn(async () => (o.admin === undefined ? { id: 'a2' } : o.admin)), findMany: jest.fn(async () => []) },
    partRequestDispatch: { createMany: jest.fn(async () => ({ count: 1 })) },
  };
  const dispatcher: any = { kick: jest.fn() };
  return { svc: new SupplierTasksService(prisma, dispatcher), prisma, dispatcher };
}

const T = 'ماكينة مونتناري 10 حصان';

describe('SupplierTasksService.unmet', () => {
  it('lists no-offer and one-offer-nobody-bought requests, skips the chosen and the multi-offer ones', async () => {
    const { svc } = build({
      requests: [
        { id: 'a', title: T, offers: 0 },
        { id: 'b', title: T, offers: 1 },
        { id: 'c', title: T, offers: 1, reveal: true },
        { id: 'd', title: T, offers: 1 },
        { id: 'e', title: T, offers: 2 },
      ],
      bought: ['d'],
    });
    const r = await svc.unmet('EG', NOW);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]).toMatchObject({ count: 2, noOffers: 1, oneOffer: 1, countryCode: 'EG', task: null });
    expect(r.groups[0].category).toMatchObject({ id: CAT });
    expect(r.groups[0].region).toMatchObject({ id: REG });
    expect(JSON.stringify(r.groups[0])).not.toContain('requestIds');
  });

  it('reads only ended requests inside the window set by market.unmetWindowDays', async () => {
    const { svc, prisma } = build({ settings: { 'market.unmetWindowDays': '7' } });
    const r = await svc.unmet('EG', NOW);
    expect(r.windowDays).toBe(7);
    const where = prisma.partRequest.findMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ['CLOSED', 'EXPIRED'] });
    expect(where.hiddenAt).toBeNull();
    expect(where.countryCode).toBe('EG');
    expect(where.createdAt.gte).toEqual(new Date(NOW.getTime() - 7 * 86_400_000));
  });

  it('shows the newest task of the group; an active one beats a closed one', async () => {
    const key = { countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: 'ماكينه مونتناري' };
    const { svc } = build({
      requests: [{ id: 'a', title: T, offers: 0 }],
      tasks: [{ id: 't-new-closed', status: 'NONE', ...key }, { id: 't-old-active', status: 'OPEN', ...key }],
    });
    const r = await svc.unmet('EG', NOW);
    expect(r.groups[0].task).toEqual({ id: 't-old-active', status: 'OPEN' });
  });
});

describe('SupplierTasksService.createTask', () => {
  const dto: any = { countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: 'ماكينه مونتناري' };

  it('opens a task for a real group, assigned to the creator', async () => {
    const { svc, prisma } = build({ requests: [{ id: 'a', title: T, offers: 0 }, { id: 'b', title: T, offers: 0 }] });
    const t: any = await svc.createTask('admin-1', dto, NOW);
    expect(prisma.supplierTask.create.mock.calls[0][0].data).toMatchObject({
      countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: 'ماكينه مونتناري', requestsCount: 2, createdById: 'admin-1', assigneeId: 'admin-1',
    });
    expect(t.requestsCount).toBe(2);
  });

  it('refuses a group that has no unmet requests (a made-up key)', async () => {
    const { svc, prisma } = build({ requests: [{ id: 'a', title: T, offers: 3 }] });
    await expect(svc.createTask('admin-1', dto, NOW)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.supplierTask.create).not.toHaveBeenCalled();
  });

  it('one active task per group: a second is a 409 naming the first', async () => {
    const { svc, prisma } = build({
      requests: [{ id: 'a', title: T, offers: 0 }],
      tasks: [{ id: 'old', status: 'IN_PROGRESS', countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: 'ماكينه مونتناري' }],
    });
    await expect(svc.createTask('admin-1', dto, NOW)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.supplierTask.create).not.toHaveBeenCalled();
  });
});

describe('SupplierTasksService.update', () => {
  it('moves OPEN → IN_PROGRESS → NONE and stamps closedAt on NONE', async () => {
    const { svc, prisma } = build();
    await svc.update(TASK, { status: 'IN_PROGRESS' }, NOW);
    expect(prisma.supplierTask.update.mock.calls[0][0].data).toMatchObject({ status: 'IN_PROGRESS', closedAt: null });
    await svc.update(TASK, { status: 'NONE' }, NOW);
    expect(prisma.supplierTask.update.mock.calls[1][0].data).toMatchObject({ status: 'NONE', closedAt: NOW });
  });

  it('a closed-by-trader task cannot be reopened by hand', async () => {
    const { svc } = build({ task: { id: TASK, status: 'TRADER_ADDED', countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: '' } });
    await expect(svc.update(TASK, { status: 'OPEN' }, NOW)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('the assignee must be an active admin', async () => {
    const { svc, prisma } = build({ admin: null });
    await expect(svc.update(TASK, { assigneeId: 'someone' }, NOW)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.findFirst.mock.calls[0][0].where).toMatchObject({ role: 'ADMIN', isActive: true });
    expect(prisma.supplierTask.update).not.toHaveBeenCalled();
  });

  it('an unknown task is a 404', async () => {
    const { svc } = build({ task: null });
    await expect(svc.update(TASK, { note: 'x' }, NOW)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('SupplierTasksService.linkTrader', () => {
  it('closes the task as TRADER_ADDED and sends the newest open matching requests as backfill dispatches', async () => {
    const { svc, prisma, dispatcher } = build({ open: [{ id: 'r1' }, { id: 'r2' }], settings: { 'market.supplierTaskBackfillMax': '5' } });
    const r = await svc.linkTrader(TASK, TRADER, NOW);
    expect(r.sent).toBe(2);
    const q = prisma.partRequest.findMany.mock.calls[0][0];
    expect(q.take).toBe(5);
    expect(q.orderBy).toEqual({ createdAt: 'desc' });
    expect(q.where).toMatchObject({ status: 'OPEN', countryCode: 'EG', regionId: REG, hiddenAt: null, userId: { not: 'tu' }, priorityReleaseAt: null, dispatches: { none: { traderId: TRADER } } });
    expect(q.where.OR).toEqual([{ categoryId: CAT }, { categories: { some: { categoryId: CAT } } }]);
    expect(prisma.partRequestDispatch.createMany.mock.calls[0][0].data).toEqual([
      { requestId: 'r1', traderId: TRADER, notifyPending: true, backfill: true },
      { requestId: 'r2', traderId: TRADER, notifyPending: true, backfill: true },
    ]);
    expect(dispatcher.kick).toHaveBeenCalled();
    expect(prisma.supplierTask.update.mock.calls[0][0].data).toMatchObject({ status: 'TRADER_ADDED', traderId: TRADER, closedAt: NOW });
  });

  it('defaults to 10 requests; nothing open means no dispatch and no kick, the task still closes', async () => {
    const { svc, prisma, dispatcher } = build({ open: [] });
    const r = await svc.linkTrader(TASK, TRADER, NOW);
    expect(prisma.partRequest.findMany.mock.calls[0][0].take).toBe(10);
    expect(r.sent).toBe(0);
    expect(prisma.partRequestDispatch.createMany).not.toHaveBeenCalled();
    expect(dispatcher.kick).not.toHaveBeenCalled();
    expect(r.task.status).toBe('TRADER_ADDED');
  });

  it('a task with no governorate matches the whole country', async () => {
    const { svc, prisma } = build({ task: { id: TASK, status: 'OPEN', countryCode: 'EG', categoryId: CAT, regionId: null, partKey: '' }, open: [] });
    await svc.linkTrader(TASK, TRADER, NOW);
    expect(prisma.partRequest.findMany.mock.calls[0][0].where.regionId).toBeUndefined();
  });

  it('refuses an inactive or missing trader, a trader outside the country, and a task that already has one', async () => {
    await expect(build({ trader: null }).svc.linkTrader(TASK, TRADER, NOW)).rejects.toBeInstanceOf(NotFoundException);
    await expect(build({ trader: { id: TRADER, userId: 'tu', isActive: false, countryCode: 'EG', servedCountries: [] } }).svc.linkTrader(TASK, TRADER, NOW)).rejects.toBeInstanceOf(NotFoundException);
    const far = build({ trader: { id: TRADER, userId: 'tu', isActive: true, countryCode: 'SA', servedCountries: [] } });
    await expect(far.svc.linkTrader(TASK, TRADER, NOW)).rejects.toBeInstanceOf(BadRequestException);
    expect(far.prisma.supplierTask.update).not.toHaveBeenCalled();
    const done = build({ task: { id: TASK, status: 'TRADER_ADDED', countryCode: 'EG', categoryId: CAT, regionId: REG, partKey: '' } });
    await expect(done.svc.linkTrader(TASK, TRADER, NOW)).rejects.toBeInstanceOf(ConflictException);
  });

  it('an exporting trader that serves the task country is accepted', async () => {
    const { svc } = build({ trader: { id: TRADER, userId: 'tu', isActive: true, countryCode: 'SA', servedCountries: [{ countryCode: 'EG' }] }, open: [] });
    await expect(svc.linkTrader(TASK, TRADER, NOW)).resolves.toBeTruthy();
  });
});
