import { delegatedRolesFor, noticeAudience, roleSeesNotice } from './notice-audience';
import { teamMemberUserIds } from './team-recipients';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationPushService } from '../open-market/notification-push.service';

describe('business notice audience (team fan-out by role)', () => {
  it('work notices → OWNER + SALES; money → OWNER + ACCOUNTS; the rest owner only', () => {
    expect(noticeAudience({ type: 'ORDER_CREATED', link: '/dashboard/sub-orders/s1' })).toBe('work');
    expect(noticeAudience({ type: 'SYSTEM_ALERT', metadata: { partRequestId: 'r1' } })).toBe('work');
    expect(noticeAudience({ type: 'SYSTEM_ALERT', metadata: { cabinOrderId: 'c1', offer: true } })).toBe('work');
    expect(noticeAudience({ type: 'RETURN_REQUESTED' })).toBe('work');
    expect(noticeAudience({ type: 'SYSTEM_ALERT', link: '/dashboard/balance' })).toBe('money');
    expect(noticeAudience({ type: 'SYSTEM_ALERT', metadata: { invoiceId: 'i1' } })).toBe('money');
    expect(noticeAudience({ type: 'PAYMENT_RECEIVED' })).toBe('money');
    expect(noticeAudience({ type: 'SYSTEM_ALERT', link: '/dashboard/settings' })).toBe('owner');
    expect(noticeAudience({ type: 'SYSTEM_ALERT', link: '/dashboard/balance', metadata: { audience: 'owner' } })).toBe('owner');
  });

  it('roleSeesNotice / delegatedRolesFor', () => {
    const work = { type: 'ORDER_CREATED' };
    const money = { type: 'PAYMENT_RECEIVED' };
    expect(roleSeesNotice('SALES', work)).toBe(true);
    expect(roleSeesNotice('ACCOUNTS', work)).toBe(false);
    expect(roleSeesNotice('ACCOUNTS', money)).toBe(true);
    expect(roleSeesNotice('SALES', money)).toBe(false);
    expect(roleSeesNotice('OWNER', { type: 'SYSTEM_ALERT' })).toBe(true);
    expect(roleSeesNotice('SALES', { type: 'SYSTEM_ALERT' })).toBe(false);
    expect(delegatedRolesFor(work)).toEqual(['SALES']);
    expect(delegatedRolesFor(money)).toEqual(['ACCOUNTS']);
    expect(delegatedRolesFor({ type: 'SYSTEM_ALERT' })).toEqual([]);
  });

  it('teamMemberUserIds: ACTIVE bound members of the wanted roles only; a failed read is owner-only', async () => {
    const prisma = { businessMember: { findMany: jest.fn(async (..._a: any[]) => [{ businessId: 'b1', userId: 'u2', role: 'SALES' }]) } };
    const map = await teamMemberUserIds(prisma, ['b1'], ['OWNER', 'SALES']);
    expect(map.get('b1')).toEqual(['u2']);
    expect(prisma.businessMember.findMany.mock.calls[0][0].where).toEqual({
      businessId: { in: ['b1'] }, status: 'ACTIVE', role: { in: ['SALES'] }, userId: { not: null },
    });
    const broken = { businessMember: { findMany: jest.fn(async (..._a: any[]) => { throw new Error('db'); }) } };
    expect((await teamMemberUserIds(broken, ['b1'], ['SALES'])).size).toBe(0);
  });
});

describe('NotificationsService: a member reading the business inbox (X-Business-Id)', () => {
  const rows = [
    { id: 'n1', traderId: 'b1', type: 'ORDER_CREATED', link: '/dashboard/sub-orders/s1', metadata: {}, read: false },
    { id: 'n2', traderId: 'b1', type: 'SYSTEM_ALERT', link: '/dashboard/balance', metadata: {}, read: false },
    { id: 'n3', traderId: 'b1', type: 'SYSTEM_ALERT', link: '/dashboard/settings', metadata: {}, read: false },
  ];
  const make = () => ({
    notification: {
      findMany: jest.fn(async (..._a: any[]) => rows),
      findFirst: jest.fn(async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null),
      updateMany: jest.fn(async (..._a: any[]) => ({ count: 1 })),
      count: jest.fn(async (..._a: any[]) => 99),
    },
  });
  const viewer = (role: string) => ({ id: 'owner', role: 'TRADER', traderProfile: { id: 'b1' }, actingMember: { userId: 'm1', role } });

  it('SALES sees work notices, ACCOUNTS money notices, neither the owner-only ones', async () => {
    const prisma = make();
    const svc = new NotificationsService(prisma as any);
    expect((await svc.findAll(viewer('SALES'))).map((n: any) => n.id)).toEqual(['n1']);
    expect((await svc.findAll(viewer('ACCOUNTS'))).map((n: any) => n.id)).toEqual(['n2']);
    expect(prisma.notification.findMany.mock.calls[0][0].where).toEqual({ traderId: 'b1' });
    expect(await svc.getUnreadCount(viewer('SALES'))).toBe(1);
  });

  it('a member cannot mark a notice of another role read', async () => {
    const prisma = make();
    const svc = new NotificationsService(prisma as any);
    expect(await svc.markAsRead('n2', viewer('SALES'))).toEqual({ count: 0 });
    expect(prisma.notification.updateMany).not.toHaveBeenCalled();
    await svc.markAsRead('n1', viewer('SALES'));
    expect(prisma.notification.updateMany).toHaveBeenCalledTimes(1);
  });

  it('the owner (no actingMember) keeps the unfiltered scope', async () => {
    const prisma = make();
    const svc = new NotificationsService(prisma as any);
    await svc.getUnreadCount({ id: 'owner', role: 'TRADER', traderProfile: { id: 'b1' } });
    expect(prisma.notification.count).toHaveBeenCalledTimes(1);
  });
});

describe('NotificationPushService: business notices also reach the right team members', () => {
  it('a work notice pushes the owner, then the SALES members', async () => {
    const prisma: any = {
      traderProfile: { findUnique: jest.fn(async (..._a: any[]) => ({ userId: 'owner', user: { locale: 'ar' } })) },
      businessMember: { findMany: jest.fn(async (..._a: any[]) => [{ businessId: 'b1', userId: 'sales1', role: 'SALES' }]) },
    };
    const push = { sendToUsers: jest.fn(async (ids: string[]) => new Set(ids)) };
    const svc = new NotificationPushService(prisma, push as any);
    const ok = await svc.handle({ id: 'n1', traderId: 'b1', type: 'ORDER_CREATED', title: 't', message: 'm', link: '/dashboard/sub-orders/s1', metadata: { subOrderId: 's1' } });
    expect(ok).toBe(true);
    expect(push.sendToUsers.mock.calls.map((c: any[]) => c[0])).toEqual([['owner'], ['sales1']]);
    expect(prisma.businessMember.findMany.mock.calls[0][0].where.role).toEqual({ in: ['SALES'] });
  });

  it('an owner-only notice is not fanned out', async () => {
    const prisma: any = {
      traderProfile: { findUnique: jest.fn(async (..._a: any[]) => ({ userId: 'owner', user: { locale: 'ar' } })) },
      businessMember: { findMany: jest.fn(async (..._a: any[]) => []) },
    };
    const push = { sendToUsers: jest.fn(async (ids: string[]) => new Set(ids)) };
    await new NotificationPushService(prisma, push as any).handle({ id: 'n1', traderId: 'b1', type: 'SYSTEM_ALERT', title: 't', message: 'm', link: '/dashboard/settings' });
    expect(push.sendToUsers).toHaveBeenCalledTimes(1);
    expect(prisma.businessMember.findMany).not.toHaveBeenCalled();
  });
});
