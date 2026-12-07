import { of, throwError } from 'rxjs';
import { MEMBER_ACTION_KINDS, MemberActionAuditService, auditRowFor, memberActionKind } from './member-action-audit';
import { MemberActionAuditInterceptor } from './member-action-audit.interceptor';
import { actorIdOf } from './member-access';

const acting = { userId: 'm1', role: 'SALES' as const, memberId: 'mem1' };
/** req.user as RolesGuard leaves it after admitting a member (the owner, plus actingMember). */
const memberReq = (over: any = {}) => ({
  method: 'PATCH',
  originalUrl: '/api/v1/sub-orders/so-1/status?x=1',
  params: { id: 'so-1' },
  user: { id: 'owner1', traderProfile: { id: 'b1' }, actingMember: acting },
  business: { businessId: 'b1', role: 'SALES', via: 'MEMBER' },
  ...over,
});

describe('auditRowFor', () => {
  it('records the real actor of a member write, the owner it ran as, the action and the entity', () => {
    expect(auditRowFor(memberReq(), 'requests.respond', 200)).toEqual({
      businessId: 'b1',
      memberUserId: 'm1',
      ownerUserId: 'owner1',
      action: 'requests.respond',
      method: 'PATCH',
      path: '/api/v1/sub-orders/so-1/status',
      entityId: 'so-1',
    });
  });

  it('nothing for reads, owners, failures', () => {
    expect(auditRowFor(memberReq({ method: 'GET' }), 'inbox.read', 200)).toBeNull();
    expect(auditRowFor(memberReq({ user: { id: 'owner1', traderProfile: { id: 'b1' } } }), 'requests.respond', 200)).toBeNull();
    expect(auditRowFor(memberReq(), 'requests.respond', 403)).toBeNull();
  });

  it('the trader deal report names its offer (offerId param)', () => {
    const row = auditRowFor(memberReq({ method: 'POST', originalUrl: '/api/v1/trader/market/offers/of1/deal', params: { offerId: 'of1' } }), 'requests.respond', 201);
    expect(row?.entityId).toBe('of1');
  });

  it('falls back to the profile id for the business and picks the first entity param', () => {
    const row = auditRowFor(memberReq({ business: undefined, params: { subOrderId: 'so-9' }, method: 'post' }), 'requests.respond', 201);
    expect(row?.businessId).toBe('b1');
    expect(row?.entityId).toBe('so-9');
    expect(row?.method).toBe('POST');
  });
});

describe('memberActionKind', () => {
  it.each([
    ['PUT', '/api/v1/trader/market/requests/r1/offer', 'offer.send'],
    ['DELETE', '/api/v1/trader/market/requests/r1/offer', 'offer.withdraw'],
    ['POST', '/api/v1/trader/market/requests/r1/decline', 'request.decline'],
    ['POST', '/api/v1/market/files', 'offer.file'],
    ['PATCH', '/api/v1/sub-orders/s1/status', 'order.status'],
    ['POST', '/api/v1/sub-orders/s1/confirm-cash-payment', 'order.cash'],
    ['POST', '/api/v1/delivery-notes/n1/confirm', 'deliveryNote.confirm'],
    ['POST', '/api/v1/supplier/listings', 'listing.create'],
    ['PATCH', '/api/v1/supplier/listings/l1', 'listing.update'],
    ['POST', '/api/v1/supplier/listings/upload/excel', 'listing.bulk'],
    ['PATCH', '/api/v1/returns/r1/status', 'return.status'],
    ['PATCH', '/api/v1/cabin/manufacturer/orders/o1/accept', 'cabinOrder.accept'],
    ['PUT', '/api/v1/cabin/manufacturer/price-book', 'cabinCatalog.update'],
    ['POST', '/api/v1/sub-orders/s1/cannot-source', 'order.cannotSource'],
    ['POST', '/api/v1/trader/market/offers/of1/deal', 'offer.dealReport'],
    ['POST', '/api/v1/somewhere/else', 'other'],
  ])('%s %s → %s', (method, path, kind) => {
    expect(memberActionKind(method, path)).toBe(kind);
    expect(MEMBER_ACTION_KINDS.includes(kind)).toBe(true);
  });
});

describe('actorIdOf', () => {
  it('the member when one acted, else the user', () => {
    expect(actorIdOf({ id: 'owner1', actingMember: { userId: 'm1' } })).toBe('m1');
    expect(actorIdOf({ id: 'owner1', actingMember: null })).toBe('owner1');
    expect(actorIdOf(undefined)).toBeUndefined();
  });
});

describe('MemberActionAuditService', () => {
  it('a failed write is logged, never thrown', async () => {
    const prisma: any = { businessMemberAction: { create: jest.fn().mockRejectedValue(new Error('db down')) } };
    const svc = new MemberActionAuditService(prisma);
    (svc as any).logger = { error: jest.fn() };
    await expect(svc.record(auditRowFor(memberReq(), 'requests.respond', 200)!)).resolves.toBeUndefined();
    expect((svc as any).logger.error).toHaveBeenCalled();
  });

  it('lists newest first for the business with who acted and a kind', async () => {
    const createdAt = new Date('2026-12-06T09:00:00Z');
    const prisma: any = {
      businessMemberAction: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'a1', businessId: 'b1', memberUserId: 'm1', ownerUserId: 'owner1', action: 'requests.respond', method: 'PUT', path: '/api/v1/trader/market/requests/r1/offer', entityId: 'r1', createdAt },
        ]),
        count: jest.fn().mockResolvedValue(21),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'm1', name: 'Sara', loginPhone: '+201000000001' }]) },
      businessMember: { findMany: jest.fn().mockResolvedValue([{ userId: 'm1', role: 'SALES', status: 'ACTIVE' }]) },
    };
    const res = await new MemberActionAuditService(prisma).list('b1', 2, 20);
    expect(prisma.businessMemberAction.findMany).toHaveBeenCalledWith({
      where: { businessId: 'b1' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 20,
    });
    expect(res).toEqual({
      items: [
        {
          id: 'a1',
          member: { userId: 'm1', name: 'Sara', phone: '+201000000001', role: 'SALES', status: 'ACTIVE' },
          kind: 'offer.send',
          action: 'requests.respond',
          method: 'PUT',
          path: '/api/v1/trader/market/requests/r1/offer',
          entityId: 'r1',
          createdAt,
        },
      ],
      total: 21,
      page: 2,
      limit: 20,
    });
  });
});

describe('MemberActionAuditInterceptor', () => {
  const ctx = (req: any, statusCode = 200) =>
    ({
      getType: () => 'http',
      getHandler: () => null,
      getClass: () => null,
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({ statusCode }) }),
    }) as any;
  const reflector: any = { getAllAndOverride: () => 'requests.respond' };

  it('writes one row after a successful member write', () => {
    const audit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const values: unknown[] = [];
    new MemberActionAuditInterceptor(reflector, audit).intercept(ctx(memberReq()), { handle: () => of({ ok: true }) }).subscribe((v) => values.push(v));
    expect(values).toEqual([{ ok: true }]);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({ memberUserId: 'm1', ownerUserId: 'owner1', action: 'requests.respond' });
  });

  it('writes nothing when the handler fails, for reads, or for owners', () => {
    const audit: any = { record: jest.fn() };
    const i = new MemberActionAuditInterceptor(reflector, audit);
    i.intercept(ctx(memberReq()), { handle: () => throwError(() => new Error('409')) }).subscribe({ error: () => undefined });
    i.intercept(ctx(memberReq({ method: 'GET' })), { handle: () => of(1) }).subscribe(() => undefined);
    i.intercept(ctx(memberReq({ user: { id: 'owner1', traderProfile: { id: 'b1' } } })), { handle: () => of(1) }).subscribe(() => undefined);
    expect(audit.record).toHaveBeenCalledTimes(0);
  });
});
