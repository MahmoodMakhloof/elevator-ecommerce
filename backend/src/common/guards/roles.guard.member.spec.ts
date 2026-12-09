import { RolesGuard } from './roles.guard';
import { MEMBER_ACTION_KEY } from '../../business/member-access';
import { ROLES_KEY } from '../decorators/roles.decorator';

/**
 * RolesGuard + @MemberAccess: an ACTIVE delegated member acts on a
 * TRADER/CABIN_MANUFACTURER endpoint for its business when the permission
 * matrix lets its role do the action; everyone else is unchanged.
 */
describe('RolesGuard member access', () => {
  const owner = { id: 'owner1', email: 'o@x', role: 'TRADER', isActive: true };
  const profile = { id: 'b1', userId: 'owner1', isActive: true, isSupplier: true, isCabinManufacturer: false, user: owner };
  let members: any[];
  let prisma: any;

  const reflectorWith = (meta: Record<string, unknown>) => ({
    getAllAndOverride: (key: string) => meta[key],
  });
  const ctxFor = (req: any) => ({
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => req }),
  });
  const guard = (roles: string[], action?: string) =>
    new RolesGuard(reflectorWith({ [ROLES_KEY]: roles, [MEMBER_ACTION_KEY]: action }) as any, prisma);
  const customer = { id: 'm1', role: 'CUSTOMER', isActive: true, traderProfile: null };

  beforeEach(() => {
    members = [{ id: 'mem1', businessId: 'b1', userId: 'm1', role: 'SALES', status: 'ACTIVE', business: profile }];
    prisma = {
      businessMember: {
        findFirst: jest.fn(async ({ where }: any) =>
          members.find(
            (m) =>
              m.userId === where.userId &&
              m.status === where.status &&
              where.role.in.includes(m.role) &&
              (!where.businessId || m.businessId === where.businessId),
          ) ?? null,
        ),
      },
      traderProfile: { findUnique: jest.fn(async () => profile) },
    };
  });

  it('a SALES member may respond to requests: runs as the business, records who acted', async () => {
    const req: any = { user: customer, headers: {} };
    await expect(guard(['TRADER', 'CABIN_MANUFACTURER'], 'requests.respond').canActivate(ctxFor(req) as any)).resolves.toBe(true);
    expect(req.user.id).toBe('owner1');
    expect(req.user.role).toBe('TRADER');
    expect(req.user.traderProfile.id).toBe('b1');
    expect(req.user.traderProfile.user).toBeUndefined();
    expect(req.user.actingMember).toEqual({ userId: 'm1', role: 'SALES', memberId: 'mem1' });
    expect(req.business.businessId).toBe('b1');
  });

  it('a SALES member is refused money reads; an ACCOUNTS member is allowed them', async () => {
    const req: any = { user: customer, headers: {} };
    await expect(guard(['TRADER'], 'money.read').canActivate(ctxFor(req) as any)).resolves.toBe(false);
    expect(req.user).toBe(customer);
    members[0].role = 'ACCOUNTS';
    await expect(guard(['TRADER'], 'money.read').canActivate(ctxFor(req) as any)).resolves.toBe(true);
    const req2: any = { user: customer, headers: {} };
    await expect(guard(['TRADER'], 'catalog.write').canActivate(ctxFor(req2) as any)).resolves.toBe(false);
  });

  it('owner-only endpoints (no @MemberAccess) stay closed to members', async () => {
    const req: any = { user: customer, headers: {} };
    await expect(guard(['TRADER']).canActivate(ctxFor(req) as any)).resolves.toBe(false);
    expect(prisma.businessMember.findFirst).not.toHaveBeenCalled();
  });

  it('a removed member is refused', async () => {
    members[0].status = 'REMOVED';
    const req: any = { user: customer, headers: {} };
    await expect(guard(['TRADER'], 'requests.respond').canActivate(ctxFor(req) as any)).resolves.toBe(false);
  });

  it('a business whose account role the endpoint does not serve is refused (supplier member on a factory endpoint)', async () => {
    const req: any = { user: customer, headers: {} };
    await expect(guard(['CABIN_MANUFACTURER'], 'requests.respond').canActivate(ctxFor(req) as any)).resolves.toBe(false);
  });

  it('a deactivated business is refused', async () => {
    prisma.traderProfile.findUnique.mockResolvedValue({ ...profile, isActive: false });
    const req: any = { user: customer, headers: {} };
    await expect(guard(['TRADER'], 'requests.respond').canActivate(ctxFor(req) as any)).resolves.toBe(false);
  });

  it('owners are unchanged: allowed by role, never rewritten, no membership lookup', async () => {
    const me = { id: 'owner1', role: 'TRADER', isActive: true, traderProfile: { id: 'b1' } };
    const req: any = { user: me, headers: { 'x-business-id': 'other' } };
    await expect(guard(['TRADER'], 'requests.respond').canActivate(ctxFor(req) as any)).resolves.toBe(true);
    expect(req.user).toBe(me);
    expect(prisma.businessMember.findFirst).not.toHaveBeenCalled();
  });

  it('on an endpoint customers may also call, a member acts for the business only when it names it', async () => {
    const plain: any = { user: customer, headers: {} };
    await expect(guard(['ADMIN', 'TRADER', 'CUSTOMER'], 'requests.respond').canActivate(ctxFor(plain) as any)).resolves.toBe(true);
    expect(plain.user).toBe(customer);
    const named: any = { user: customer, headers: { 'x-business-id': 'b1' } };
    await expect(guard(['ADMIN', 'TRADER', 'CUSTOMER'], 'requests.respond').canActivate(ctxFor(named) as any)).resolves.toBe(true);
    expect(named.user.id).toBe('owner1');
  });

  it('admins never act as members', async () => {
    const admin = { id: 'a1', role: 'ADMIN', isActive: true, traderProfile: null };
    const req: any = { user: admin, headers: { 'x-business-id': 'b1' } };
    await expect(guard(['TRADER'], 'requests.respond').canActivate(ctxFor(req) as any)).resolves.toBe(false);
  });
});

/** Owner-only handlers must never carry @MemberAccess (pay dues, profile, settings, team-ish config). */
describe('owner-only endpoints carry no @MemberAccess', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fs = require('fs');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const path = require('path');
  const ownerOnly: Record<string, string[]> = {
    'traders/traders.controller.ts': ['updateMyProfile', 'initiateMySettlement', 'updateMySections', 'toggleMySection'],
    'commissions/trader-commission.controller.ts': ['payByTransfer', 'payFromHeld'],
    'open-market/open-market.controller.ts': ['setCategories', 'setCountries'],
    'open-market/market-complete.controller.ts': ['subscribe', 'receipt', 'cancel', 'buyFeatured', 'featuredReceipt', 'cancelFeatured'],
    'whatsapp/whatsapp-trader.controller.ts': ['status', 'linkCode', 'setNotify', 'unlink'],
  };
  /** The decorator lines right above `name(` (back to the previous handler body). */
  const decoratorsOf = (src: string, name: string): string[] => {
    const lines = src.split('\n');
    const out: string[][] = [];
    lines.forEach((l, i) => {
      if (!new RegExp(`^\\s*(async\\s+)?${name}\\s*\\(`).test(l)) return;
      const block: string[] = [];
      for (let k = i - 1; k >= 0 && !/^\s*}\s*$/.test(lines[k]) && !/^\s*constructor/.test(lines[k]); k--) block.push(lines[k]);
      out.push(block);
    });
    return out.flat();
  };
  /** Reclassified by the team-access security review: a money action, never SALES work. */
  const memberActionOf = (file: string, name: string): string | null => {
    const src = fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
    const line = decoratorsOf(src, name).find((l) => l.includes('@MemberAccess'));
    return line ? (/@MemberAccess\('([^']+)'\)/.exec(line)?.[1] ?? null) : null;
  };
  it('confirm-cash-payment is money.confirm (OWNER / ACCOUNTS), not requests.respond', () => {
    expect(memberActionOf('sub-orders/sub-orders.controller.ts', 'confirmCashPayment')).toBe('money.confirm');
  });
  for (const [file, names] of Object.entries(ownerOnly)) {
    for (const name of names) {
      it(`${file} ${name}`, () => {
        const src = fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
        expect(decoratorsOf(src, name).some((l) => l.includes('@MemberAccess'))).toBe(false);
      });
    }
  }
});

describe('RolesGuard member access without @Roles', () => {
  const reflectorWith = (meta: Record<string, unknown>) => ({ getAllAndOverride: (key: string) => meta[key] });
  const ctxFor = (req: any) => ({ getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => req }) });
  it('stays open to everyone and only adds the member path when a business is named', async () => {
    const prisma: any = { businessMember: { findFirst: jest.fn().mockResolvedValue(null) }, traderProfile: { findUnique: jest.fn() } };
    const g = new RolesGuard(reflectorWith({ [MEMBER_ACTION_KEY]: 'requests.respond' }) as any, prisma);
    const admin: any = { user: { id: 'a', role: 'ADMIN', isActive: true }, headers: {} };
    await expect(g.canActivate(ctxFor(admin) as any)).resolves.toBe(true);
    const customer: any = { user: { id: 'c', role: 'CUSTOMER', isActive: true, traderProfile: null }, headers: { 'x-business-id': 'b1' } };
    await expect(g.canActivate(ctxFor(customer) as any)).resolves.toBe(true);
    expect(customer.user.id).toBe('c');
  });
});
