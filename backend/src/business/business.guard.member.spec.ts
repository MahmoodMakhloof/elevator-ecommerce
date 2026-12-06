import { ForbiddenException } from '@nestjs/common';
import { BUSINESS_ACTION_KEY, BusinessGuard } from './business.guard';
import { MEMBER_ACTION_KEY } from './member-access';
import { RolesGuard } from '../common/guards/roles.guard';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { userThrottleTracker } from '../common/throttle/user-throttle.guard';

/**
 * A route that combines RolesGuard + @MemberAccess with BusinessGuard: once
 * RolesGuard has swapped req.user to the owner, BusinessGuard must keep the
 * member's context (never re-resolve as OWNER), so a member cannot escalate.
 */
describe('BusinessGuard after @MemberAccess (no escalation)', () => {
  const owner = { id: 'owner1', email: 'o@x', role: 'TRADER', isActive: true };
  const profile = { id: 'b1', userId: 'owner1', isActive: true, isSupplier: true, isCabinManufacturer: false, user: owner };
  const reflectorWith = (meta: Record<string, unknown>) => ({ getAllAndOverride: (key: string) => meta[key] });
  const ctxFor = (req: any) => ({ getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => req }) }) as any;
  let role: string;
  let prisma: any;

  beforeEach(() => {
    role = 'SALES';
    prisma = {
      businessMember: {
        findFirst: jest.fn(async ({ where }: any) => {
          // The owner path asks for the OWNER row; members ask for SALES/ACCOUNTS.
          if (where.role === 'OWNER') return { id: 'ownerRow' };
          if (where.userId !== 'm1' || !where.role.in.includes(role)) return null;
          return { id: 'mem1', businessId: 'b1', userId: 'm1', role, status: 'ACTIVE', business: profile };
        }),
      },
      traderProfile: { findUnique: jest.fn(async () => profile) },
    };
  });

  /** Runs both guards in order, the way @UseGuards(JwtAuthGuard, RolesGuard, BusinessGuard) would. */
  async function run(memberAction: string, businessAction: string) {
    const req: any = { user: { id: 'm1', role: 'CUSTOMER', isActive: true, traderProfile: null }, headers: {} };
    const roles = new RolesGuard(reflectorWith({ [ROLES_KEY]: ['TRADER'], [MEMBER_ACTION_KEY]: memberAction }) as any, prisma);
    const business = new BusinessGuard(reflectorWith({ [BUSINESS_ACTION_KEY]: businessAction }) as any, prisma);
    expect(await roles.canActivate(ctxFor(req))).toBe(true);
    expect(req.user.id).toBe('owner1');
    return { req, result: business.canActivate(ctxFor(req)) };
  }

  it('SALES let in for requests.respond cannot pass a money.write / team.manage / profile.write BusinessGuard', async () => {
    for (const action of ['money.write', 'team.manage', 'profile.write', 'money.read']) {
      const { req, result } = await run('requests.respond', action);
      await expect(result).rejects.toBeInstanceOf(ForbiddenException);
      expect(req.business.role).toBe('SALES');
      expect(req.business.via).toBe('MEMBER');
    }
  });

  it('the same member passes an action its own role allows, and the context stays the member one', async () => {
    const { req, result } = await run('requests.respond', 'requests.respond');
    await expect(result).resolves.toBe(true);
    expect(req.business).toMatchObject({ businessId: 'b1', role: 'SALES', via: 'MEMBER' });
  });

  it('never re-resolves: the OWNER row is not looked up for an acting member', async () => {
    const { result } = await run('requests.respond', 'requests.respond');
    await result;
    const ownerLookups = prisma.businessMember.findFirst.mock.calls.filter((c: any[]) => c[0].where.role === 'OWNER');
    expect(ownerLookups).toEqual([]);
  });

  it('a forged actingMember without the member context RolesGuard sets is refused', async () => {
    const g = new BusinessGuard(reflectorWith({ [BUSINESS_ACTION_KEY]: 'requests.respond' }) as any, prisma);
    const forged: any = { user: { ...owner, traderProfile: profile, actingMember: { userId: 'm1', role: 'SALES', memberId: 'mem1' } }, headers: {} };
    await expect(g.canActivate(ctxFor(forged))).rejects.toBeInstanceOf(ForbiddenException);
    const wrongBiz: any = { ...forged, business: { businessId: 'other', role: 'SALES', via: 'MEMBER' } };
    await expect(g.canActivate(ctxFor(wrongBiz))).rejects.toBeInstanceOf(ForbiddenException);
    const ownerCtx: any = { ...forged, business: { businessId: 'b1', role: 'OWNER', via: 'OWNER' } };
    await expect(g.canActivate(ctxFor(ownerCtx))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('resolve() filters inactive businesses in the query, before ordering', async () => {
    const g = new BusinessGuard(null as any, prisma);
    await g.resolve({ id: 'm1', role: 'CUSTOMER' });
    const where = prisma.businessMember.findFirst.mock.calls[0][0].where;
    expect(where.business).toEqual({ isActive: true });
  });
});

describe('UserThrottleGuard tracker for team members', () => {
  it('counts an acting member on its own id, not the owner it acts as', () => {
    expect(userThrottleTracker({ user: { id: 'owner1', actingMember: { userId: 'm1' } }, ip: '1.2.3.4' })).toBe('u:m1');
    expect(userThrottleTracker({ user: { id: 'owner1', actingMember: null }, ip: '1.2.3.4' })).toBe('u:owner1');
    expect(userThrottleTracker({ user: { id: 'owner1' } })).toBe('u:owner1');
  });
});
