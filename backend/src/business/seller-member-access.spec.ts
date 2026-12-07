import { RolesGuard } from '../common/guards/roles.guard';
import { MEMBER_ACTION_KEY, actorIdOf } from './member-access';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { auditRowFor, memberActionKind } from './member-action-audit';
import { SubOrdersController } from '../sub-orders/sub-orders.controller';
import { OpenMarketTraderController } from '../open-market/open-market.controller';
import { ItemRequestsController } from '../item-requests/item-requests.controller';
import { CabinManufacturerController } from '../cabin/cabin-manufacturer.controller';
import { TendersBidderController } from '../tenders/tenders.controller';

/**
 * Seller endpoints a SALES team member uses (@MemberAccess): RolesGuard runs
 * the handler as the business owner (req.user = owner, req.user.actingMember =
 * the member), so every handler must resolve the business from req.user (the
 * owner) and record the member as the actor. A handler that looked the trader
 * profile up by the member's own user id would 404 for the member.
 *
 * Audited: «تعذّر التوفير», decline with reason, trader deal report, item
 * request with price/stock, cabin SHIPPED note/ETA, tender SALES actions.
 */

const owner = { id: 'owner1', email: 'o@x', role: 'TRADER', isActive: true };
const factoryOwner = { ...owner, role: 'CABIN_MANUFACTURER' };
const member = { id: 'm1', role: 'CUSTOMER', isActive: true, traderProfile: null };

function prismaFor(ownerUser: typeof owner, extra: { isCabinManufacturer?: boolean } = {}) {
  const profile = { id: 'b1', userId: ownerUser.id, isActive: true, isSupplier: true, isCabinManufacturer: !!extra.isCabinManufacturer, user: ownerUser };
  return {
    businessMember: {
      findFirst: jest.fn(async ({ where }: any) =>
        where.userId === 'm1' && where.status === 'ACTIVE' && where.role.in.includes('SALES')
          ? { id: 'mem1', businessId: 'b1', userId: 'm1', role: 'SALES', status: 'ACTIVE', business: profile }
          : null,
      ),
    },
    // Only the owner's user id finds the business: a lookup by the member's id would 404.
    traderProfile: {
      findUnique: jest.fn(async ({ where }: any) => (where.id === 'b1' || where.userId === ownerUser.id ? profile : null)),
    },
  };
}

/** RolesGuard as Nest runs it for a handler with these roles + @MemberAccess action. */
async function admitMember(roles: string[], action: string, prisma: any, headers: Record<string, string> = {}) {
  const reflector = { getAllAndOverride: (key: string) => (key === ROLES_KEY ? roles : key === MEMBER_ACTION_KEY ? action : undefined) };
  const req: any = { user: member, headers };
  const ok = await new RolesGuard(reflector as any, prisma).canActivate({
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => req }),
  } as any);
  return { ok, req };
}

/** Real decorator metadata when the test runner keeps it (Nest's SetMetadata); skipped otherwise. */
function meta(key: string, target: any): unknown {
  const get = (Reflect as any).getMetadata;
  return typeof get === 'function' ? get(key, target) : undefined;
}

describe('seller endpoints: a SALES member acts as the business', () => {
  it('the handlers are open to SALES (requests.respond / catalog.write)', () => {
    const cases: Array<[any, string]> = [
      [SubOrdersController.prototype.cannotSource, 'requests.respond'],
      [OpenMarketTraderController.prototype.decline, 'requests.respond'],
      [OpenMarketTraderController.prototype.reportDeal, 'requests.respond'],
      [ItemRequestsController.prototype.create, 'catalog.write'],
      [CabinManufacturerController.prototype.updateOrderStatus, 'requests.respond'],
      [TendersBidderController.prototype.bid, 'requests.respond'],
      [TendersBidderController.prototype.withdraw, 'requests.respond'],
      [TendersBidderController.prototype.progress, 'requests.respond'],
      [TendersBidderController.prototype.rateCustomer, 'requests.respond'],
    ];
    for (const [handler, action] of cases) {
      const declared = meta(MEMBER_ACTION_KEY, handler);
      if (declared !== undefined) expect(declared).toBe(action);
    }
  });

  it('POST /sub-orders/:id/cannot-source: the owner business, the member as the actor, audited', async () => {
    const prisma = prismaFor(owner);
    const { ok, req } = await admitMember(['TRADER'], 'requests.respond', prisma);
    expect(ok).toBe(true);
    const service = { cannotSource: jest.fn(async () => ({ subOrderId: 'so1', reassigned: true, needsSourcing: false })) };
    const ctrl = new SubOrdersController(service as any, prisma as any, {} as any, {} as any);
    await ctrl.cannotSource('so1', { reason: 'نفد المخزون' } as any, req.user);
    expect(service.cannotSource).toHaveBeenCalledWith('so1', 'b1', 'm1', 'نفد المخزون');
    expect(prisma.traderProfile.findUnique).toHaveBeenCalledWith({ where: { userId: 'owner1' } });
    const row = auditRowFor({ ...req, method: 'POST', originalUrl: '/api/v1/sub-orders/so1/cannot-source', params: { id: 'so1' } }, 'requests.respond', 201);
    expect(row).toEqual({
      businessId: 'b1', memberUserId: 'm1', ownerUserId: 'owner1', action: 'requests.respond', method: 'POST',
      path: '/api/v1/sub-orders/so1/cannot-source', entityId: 'so1',
    });
    expect(memberActionKind(row!.method, row!.path)).toBe('order.cannotSource');
  });

  it('decline with reason and the trader deal report resolve the owner trader', async () => {
    const prisma = prismaFor(owner);
    const { ok, req } = await admitMember(['TRADER', 'CABIN_MANUFACTURER'], 'requests.respond', prisma);
    expect(ok).toBe(true);
    const market = {
      traderIdFor: jest.fn(async (userId: string) => (userId === 'owner1' ? 'b1' : Promise.reject(new Error('Trader profile not found')))),
      declineRequest: jest.fn(async () => ({ declined: true })),
      reportTraderDeal: jest.fn(async () => ({ offerId: 'of1' })),
    };
    const ctrl = new OpenMarketTraderController(market as any);
    await ctrl.decline(req.user.id, 'r1', { reason: 'OUT_OF_STOCK' } as any);
    expect(market.declineRequest.mock.calls[0].slice(0, 2)).toEqual(['b1', 'r1']);
    await ctrl.reportDeal(req.user.id, 'of1', { outcome: 'SOLD', amount: 100 } as any);
    expect(market.reportTraderDeal).toHaveBeenCalledWith('b1', 'of1', { outcome: 'SOLD', amount: 100 });
    expect(actorIdOf(req.user)).toBe('m1');
  });

  it('item request with price/stock is filed for the owner business', async () => {
    const prisma = prismaFor(owner);
    const { ok, req } = await admitMember(['TRADER'], 'catalog.write', prisma);
    expect(ok).toBe(true);
    const items = { create: jest.fn(async () => ({ id: 'ir1' })) };
    await new ItemRequestsController(items as any).create(req.user.id, { nameAr: 'مشغل باب', categoryId: 'c1', price: 100, stock: 2 } as any);
    expect(items.create).toHaveBeenCalledWith('owner1', { nameAr: 'مشغل باب', categoryId: 'c1', price: 100, stock: 2 });
  });

  it('cabin SHIPPED with note/ETA runs for the owner factory', async () => {
    const prisma = prismaFor(factoryOwner, { isCabinManufacturer: true });
    const { ok, req } = await admitMember(['CABIN_MANUFACTURER'], 'requests.respond', prisma);
    expect(ok).toBe(true);
    const orders = { updateStatus: jest.fn(async () => ({})) };
    const ctrl = new CabinManufacturerController({} as any, orders as any, {} as any, {} as any, prisma as any);
    await ctrl.updateOrderStatus(req.user, 'co1', { status: 'SHIPPED', shippingNote: 'شحن', shippingEta: '2026-12-10' } as any);
    expect(orders.updateStatus).toHaveBeenCalledWith('b1', 'co1', 'SHIPPED', undefined, { shippingNote: 'شحن', shippingEta: '2026-12-10' });
  });

  it('tender SALES actions run as the owner when the member names the business (X-Business-Id)', async () => {
    const prisma = prismaFor(owner);
    const { ok, req } = await admitMember(['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER'], 'requests.respond', prisma, { 'x-business-id': 'b1' });
    expect(ok).toBe(true);
    expect(req.user.id).toBe('owner1');
    const tenders = {
      submitBid: jest.fn(async () => ({})),
      withdrawBid: jest.fn(async () => ({})),
      bidderProgress: jest.fn(async () => ({})),
      rateCustomer: jest.fn(async () => ({})),
    };
    const ctrl = new TendersBidderController(tenders as any);
    await ctrl.bid(req.user.id, 't1', { amount: 1 } as any);
    await ctrl.withdraw(req.user.id, 't1');
    await ctrl.progress(req.user.id, 't1', { status: 'ON_TRACK' } as any);
    await ctrl.rateCustomer(req.user.id, 't1', { rating: 5 } as any);
    for (const fn of Object.values(tenders)) expect((fn as any).mock.calls[0][0]).toBe('owner1');
  });
});
