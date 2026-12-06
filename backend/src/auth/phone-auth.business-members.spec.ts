import { ForbiddenException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService } from './phone-auth.service';
import { hashOtp } from './phone-otp.util';

/**
 * Phone sign-in with audience=business for team members: an ACTIVE delegated
 * member (SALES / ACCOUNTS) of an active business gets a session scoped to
 * that business with their role; removed members, pending invites and plain
 * customers are refused; the customer audience is untouched.
 */
describe('PhoneAuthService business sign-in for team members', () => {
  const PHONE = '+201012345678';
  const NOW = new Date('2026-12-07T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;
  let auth: { sessionFor: jest.Mock };
  let rows: any[];
  let team: { bindInvites: jest.Mock };

  const biz = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    companyName: `Company ${id}`,
    logo: null,
    isActive: true,
    isSupplier: true,
    isCabinManufacturer: false,
    ...over,
  });
  const member = (over: Record<string, unknown>) => ({
    userId: 'u1',
    status: 'ACTIVE',
    role: 'SALES',
    joinedAt: new Date('2026-12-01T00:00:00Z'),
    createdAt: new Date('2026-12-01T00:00:00Z'),
    business: biz('b1'),
    ...over,
  });
  const customer = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    loginPhone: PHONE,
    role: 'CUSTOMER',
    locale: 'ar',
    isActive: true,
    anonymizedAt: null,
    traderProfile: null,
    ...over,
  });

  /** findMany over `rows`, honouring the where/orderBy the service sends. */
  const fakeFindMany = async ({ where, orderBy }: any) => {
    const roles: string[] | undefined = where?.role?.in;
    const out = rows.filter(
      (r) =>
        r.userId === where.userId &&
        r.status === where.status &&
        (!roles || roles.includes(r.role)) &&
        (where.business?.isActive === undefined || r.business?.isActive === where.business.isActive),
    );
    const first = Array.isArray(orderBy) ? orderBy[0] : orderBy;
    if (first?.joinedAt === 'desc') out.sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime());
    return out.map((r) => ({ role: r.role, business: r.business }));
  };

  const make = () =>
    new PhoneAuthService(prisma as any, auth as any, provider, { ...readWhatsAppEnv({}), enabled: true }, undefined, team as any);

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-config-0123456789';
    rows = [];
    prisma = createMockPrisma(['phoneOtp', 'user', 'businessMember']);
    prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o1', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0 });
    prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
    prisma.businessMember.findMany.mockImplementation(fakeFindMany);
    prisma.businessMember.count.mockResolvedValue(0);
    provider = new FakeWhatsAppProvider();
    auth = { sessionFor: jest.fn((u) => ({ user: { id: u.id, role: u.role }, token: 'jwt' })) };
    team = { bindInvites: jest.fn().mockResolvedValue(0) };
  });

  it('lets an ACTIVE SALES member in, scoped to that business with their role', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    rows = [member({ role: 'SALES' })];
    const r: any = await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    expect(r.token).toBe('jwt');
    expect(r.user.role).toBe('CUSTOMER');
    expect(r.business).toEqual({
      id: 'b1',
      companyName: 'Company b1',
      logo: null,
      role: 'SALES',
      via: 'MEMBER',
      capabilities: { supplier: true, cabinManufacturer: false },
    });
    expect(r.memberships).toHaveLength(1);
  });

  it('an ACCOUNTS member of several businesses gets the most recently joined one first, and the list', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    rows = [
      member({ role: 'ACCOUNTS', business: biz('old'), joinedAt: new Date('2026-11-01T00:00:00Z') }),
      member({ role: 'SALES', business: biz('new', { isSupplier: false, isCabinManufacturer: true }), joinedAt: new Date('2026-12-05T00:00:00Z') }),
    ];
    const r: any = await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    expect(r.business.id).toBe('new');
    expect(r.business.capabilities).toEqual({ supplier: false, cabinManufacturer: true });
    expect(r.memberships.map((m: any) => [m.id, m.role])).toEqual([
      ['new', 'SALES'],
      ['old', 'ACCOUNTS'],
    ]);
  });

  it('refuses a removed member (403 NO_BUSINESS_ACCESS)', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    rows = [member({ status: 'REMOVED' })];
    const err: any = await make()
      .verify(PHONE, '123456', undefined, NOW, undefined, 'business')
      .then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect((err.getResponse?.() ?? err.response).code).toBe('NO_BUSINESS_ACCESS');
  });

  it('refuses a customer with no membership at all (accountKind CUSTOMER)', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    const err: any = await make()
      .verify(PHONE, '123456', undefined, NOW, undefined, 'business')
      .then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect((err.getResponse?.() ?? err.response).accountKind).toBe('CUSTOMER');
  });

  it('a verified provider without a membership is refused with accountKind PROVIDER', async () => {
    prisma.user.findUnique.mockResolvedValue(customer({ serviceProviderProfile: { id: 'sp1' } }));
    const err: any = await make()
      .verify(PHONE, '123456', undefined, NOW, undefined, 'business')
      .then(() => null, (e: unknown) => e);
    expect((err.getResponse?.() ?? err.response).accountKind).toBe('PROVIDER');
    prisma.user.findUnique.mockResolvedValue(customer({ proType: 'TECHNICIAN', proVerifiedAt: NOW }));
    const err2: any = await make()
      .verify(PHONE, '123456', undefined, NOW, undefined, 'business')
      .then(() => null, (e: unknown) => e);
    expect((err2.getResponse?.() ?? err2.response).accountKind).toBe('PROVIDER');
  });

  it('refuses a member whose business is deactivated, and a still-pending invite', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    rows = [member({ business: biz('b1', { isActive: false }) }), member({ status: 'INVITED', business: biz('b2') })];
    await expect(make().verify(PHONE, '123456', undefined, NOW, undefined, 'business')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('an OWNER row never grants access to someone without the business (owner powers come only from owning it)', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    rows = [member({ role: 'OWNER' })];
    await expect(make().verify(PHONE, '123456', undefined, NOW, undefined, 'business')).rejects.toBeInstanceOf(ForbiddenException);
    const where = prisma.businessMember.findMany.mock.calls[0][0].where;
    expect(where.role).toEqual({ in: ['SALES', 'ACCOUNTS'] });
    expect(where.status).toBe('ACTIVE');
  });

  it('an invite addressed to the phone is bound at sign-in, then counts', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    rows = [member({ status: 'INVITED' })];
    team.bindInvites.mockImplementation(async () => {
      rows[0].status = 'ACTIVE';
      return 1;
    });
    const r: any = await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    expect(team.bindInvites).toHaveBeenCalledWith('u1', PHONE);
    expect(r.business.role).toBe('SALES');
  });

  it('the owner of a business signs in as OWNER of it without a membership lookup', async () => {
    prisma.user.findUnique.mockResolvedValue(
      customer({ role: 'TRADER', traderProfile: { id: 'tp1', companyName: 'Own Co', isActive: true, isSupplier: true, isCabinManufacturer: false } }),
    );
    const r: any = await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    expect(r.business).toMatchObject({ id: 'tp1', role: 'OWNER', via: 'OWNER' });
    expect(prisma.businessMember.findMany).not.toHaveBeenCalled();
  });

  it('the customer audience is unchanged: no membership needed, no business in the answer', async () => {
    prisma.user.findUnique.mockResolvedValue(customer());
    const r: any = await make().verify(PHONE, '123456', undefined, NOW);
    expect(r.business).toBeUndefined();
    expect(prisma.businessMember.findMany).not.toHaveBeenCalled();
  });
});
