import { ConflictException, ForbiddenException } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { actBlocked, isActable } from '../common/auth/act-session';
import { SAFE_PATH } from '../common/safe-path';
import { ActAsGuard, ActAsInterceptor } from './act-as.guard';
import { ActAsService } from './act-as.service';

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const http = (req: any) => ({ getType: () => 'http', switchToHttp: () => ({ getRequest: () => req }) }) as any;
const req = (over: any = {}) => ({ method: 'POST', originalUrl: '/api/v1/open-market/requests', headers: {}, cookies: {}, body: {}, ...over });

describe('act-as rules', () => {
  it('never acts as staff', () => {
    for (const r of ['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER']) expect(isActable(r)).toBe(true);
    for (const r of ['ADMIN', 'FINANCE', 'SALES', '', undefined, null]) expect(isActable(r)).toBe(false);
  });

  it('keeps the sign-in identity, linked systems and withdrawals for the owner', () => {
    for (const [m, p] of [
      ['PATCH', '/auth/change-password'], ['POST', '/auth/otp/request'], ['POST', '/auth/email/verify'], ['POST', '/auth/totp/enroll'],
      ['DELETE', '/auth/me'], ['POST', '/client/whatsapp/link-code'], ['POST', '/trader/whatsapp/link-code'], ['POST', '/wallet/withdrawals'],
      ['POST', '//wallet//withdrawals/'], ['POST', '/WALLET/withdrawals?x=1'], ['POST', '/business/team/invite'], ['POST', '/cabin/studio-token'],
    ]) expect([p, actBlocked(m, p)]).toEqual([p, true]);
    expect(actBlocked('PATCH', '/auth/me', { email: 'x@y.z' })).toBe(true);
  });

  it('leaves everything a customer or trader does open', () => {
    for (const [m, p] of [
      ['POST', '/open-market/requests'], ['POST', '/used-market/listings'], ['POST', '/tenders'], ['POST', '/service-jobs'], ['POST', '/orders'],
      ['POST', '/auth/logout'], ['GET', '/wallet/withdrawals'], ['POST', '/users/addresses'],
    ]) expect([p, actBlocked(m, p)]).toEqual([p, false]);
    expect(actBlocked('PATCH', '/auth/me', { name: 'أحمد' })).toBe(false);
  });

  it('opens same-site paths only', () => {
    for (const p of ['/used/new', '/tenders?tab=mine']) expect(SAFE_PATH.test(p)).toBe(true);
    for (const p of ['//evil.com', '/\\evil.com', 'https://evil.com', '/a b', 'javascript:alert(1)']) expect(SAFE_PATH.test(p)).toBe(false);
  });
});

describe('ActAsGuard / ActAsInterceptor', () => {
  const act = jwt({ sub: 'c1', scope: 'act', act: 'admin1' });
  it('refuses a blocked call in an act session, and only there', () => {
    const guard = new ActAsGuard();
    const url = '/api/v1/wallet/withdrawals';
    expect(() => guard.canActivate(http(req({ originalUrl: url, headers: { authorization: `Bearer ${act}` } })))).toThrow(ForbiddenException);
    expect(guard.canActivate(http(req({ originalUrl: url, headers: { authorization: `Bearer ${jwt({ sub: 'c1' })}` } })))).toBe(true);
    expect(guard.canActivate(http(req({ headers: { authorization: `Bearer ${act}` } })))).toBe(true);
  });

  it('logs each change with the admin, without the body', async () => {
    const prisma = createMockPrisma(['activityLog']);
    prisma.activityLog.create.mockResolvedValue({});
    const i = new ActAsInterceptor(prisma as any);
    const r = req({ headers: { authorization: `Bearer ${act}` }, user: { id: 'c1' }, body: { note: 'secret' } });
    await lastValueFrom(i.intercept(http(r), { handle: () => of({ id: 'req9' }) }));
    const { data } = prisma.activityLog.create.mock.calls[0][0];
    expect(data).toMatchObject({ userId: 'admin1', entityId: 'c1', action: 'act_as.write', metadata: { path: '/open-market/requests', resultId: 'req9' } });
    expect(JSON.stringify(data)).not.toContain('secret');
    await lastValueFrom(i.intercept(http({ ...r, method: 'GET' }), { handle: () => of({}) }));
    expect(prisma.activityLog.create).toHaveBeenCalledTimes(1);
  });
});

describe('ActAsService', () => {
  const target = (o: object = {}) => ({ id: 'c1', name: 'أحمد', email: null, role: 'CUSTOMER', isActive: true, anonymizedAt: null, tokenVersion: 0, loginPhone: '+201012345678', isShadow: true, claimedAt: null, traderProfile: null, ...o });
  const setup = (t: any) => {
    const prisma = createMockPrisma(['user', 'activityLog']);
    prisma.user.findUnique.mockImplementation(async ({ where }: any) => (where.id === 'admin1' ? { id: 'admin1', tokenVersion: 3 } : t));
    prisma.user.create.mockResolvedValue(target());
    prisma.activityLog.create.mockResolvedValue({});
    const auth = { actToken: jest.fn(() => 'tok') };
    return { prisma, auth, service: new ActAsService(prisma as any, auth as any) };
  };

  it('opens an account with the name and number when the number is new', async () => {
    const { prisma, service } = setup(null);
    prisma.user.findUnique.mockImplementation(async ({ where }: any) => (where.loginPhone ? null : where.id === 'admin1' ? { id: 'admin1', tokenVersion: 3 } : target()));
    const s = await service.start('admin1', { phone: '01012345678', name: 'أحمد', path: '/used/new' });
    expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ name: 'أحمد', loginPhone: '+201012345678', loginPhoneVerifiedAt: null, isShadow: true, role: 'CUSTOMER' });
    expect(s.result.account.created).toBe(true);
    expect(s.result.url).toMatch(/\/used\/new$/);
    expect(JSON.stringify(s.result)).not.toContain('tok"');
    expect(prisma.activityLog.create).toHaveBeenCalled();
  });

  it('refuses staff, disabled accounts, and the trader portal for a customer', async () => {
    for (const t of [target({ role: 'ADMIN' }), target({ role: 'FINANCE' }), target({ isActive: false }), target({ anonymizedAt: new Date() })]) {
      const { service, auth, prisma } = setup(t);
      await expect(service.start('admin1', { userId: 'c1' })).rejects.toBeInstanceOf(ConflictException);
      expect(auth.actToken).not.toHaveBeenCalled();
      expect(prisma.activityLog.create).not.toHaveBeenCalled();
    }
    await expect(setup(target()).service.start('admin1', { userId: 'c1', app: 'trader' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('says nothing about a staff number on lookup', async () => {
    expect(await setup(target({ role: 'ADMIN', name: 'Boss' })).service.lookup({ phone: '01012345678' })).toEqual({ phone: '+201012345678', exists: true, eligible: false });
  });
});
