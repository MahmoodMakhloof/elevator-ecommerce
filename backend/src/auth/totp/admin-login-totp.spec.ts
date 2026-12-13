import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../auth.service';
import { PhoneAuthService } from '../phone-auth.service';

jest.mock('bcrypt', () => ({ hash: jest.fn().mockResolvedValue('hashed'), compare: jest.fn() }));

/** Login branching for SEC-11: who gets a session, and who gets a challenge instead. */
describe('AuthService.login — admin two-factor branching', () => {
  const base = {
    id: 'u1',
    email: 'a@montra.test',
    password: 'hash',
    name: 'A',
    phone: null,
    isActive: true,
    tokenVersion: 3,
    traderProfile: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    totpEnabledAt: null as Date | null,
    role: 'ADMIN',
  };

  let prisma: any;
  let lockout: any;
  let totp: any;
  let service: AuthService;

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    lockout = { isLocked: jest.fn().mockResolvedValue(false), recordFailure: jest.fn(), reset: jest.fn() };
    totp = {
      issueChallenge: jest.fn().mockReturnValue({ requiresTotp: true, challengeToken: 'chal', expiresInSeconds: 300 }),
      completeLogin: jest.fn(),
    };
    const jwt = { sign: jest.fn().mockReturnValue('session-token') } as unknown as JwtService;
    service = new AuthService(prisma, jwt, { isConfigured: true, send: jest.fn() } as any, lockout, undefined, totp);
    (bcrypt.compare as jest.Mock).mockReset().mockResolvedValue(true);
  });

  it('an admin WITH two-factor gets a challenge, never a session', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...base, totpEnabledAt: new Date() });
    const r: any = await service.login({ email: base.email, password: 'pw' } as any, '1.2.3.4');
    expect(r).toEqual({ requiresTotp: true, challengeToken: 'chal', expiresInSeconds: 300 });
    expect(r.token).toBeUndefined();
    expect(r.user).toBeUndefined();
    expect(totp.issueChallenge).toHaveBeenCalledTimes(1);
    // password alone must not wipe the wrong-code record
    expect(lockout.reset).not.toHaveBeenCalled();
  });

  it('the challenge is returned for client=app too (no bearer token without the code)', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...base, totpEnabledAt: new Date() });
    const r: any = await service.login({ email: base.email, password: 'pw', client: 'app' } as any);
    expect(r.requiresTotp).toBe(true);
    expect(r.token).toBeUndefined();
  });

  it('an admin WITHOUT two-factor still gets a normal session (enforcement is a separate, route-level restriction)', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...base, totpEnabledAt: null });
    const r: any = await service.login({ email: base.email, password: 'pw' } as any);
    expect(r.token).toBe('session-token');
    expect(r.user.role).toBe('ADMIN');
    expect(totp.issueChallenge).not.toHaveBeenCalled();
    expect(lockout.reset).toHaveBeenCalled();
  });

  it('a non-admin is never challenged, even with a stray totpEnabledAt', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...base, role: 'CUSTOMER', totpEnabledAt: new Date() });
    const r: any = await service.login({ email: base.email, password: 'pw' } as any);
    expect(r.token).toBe('session-token');
    expect(totp.issueChallenge).not.toHaveBeenCalled();
  });

  it('a wrong password never reaches the challenge (and does not reveal that 2FA is on)', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...base, totpEnabledAt: new Date() });
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);
    await expect(service.login({ email: base.email, password: 'bad' } as any)).rejects.toMatchObject({ status: 401 });
    expect(totp.issueChallenge).not.toHaveBeenCalled();
    expect(lockout.recordFailure).toHaveBeenCalled();
  });

  it('loginWithTotp mints the session from the verified admin (web and app)', async () => {
    totp.completeLogin.mockResolvedValue({ ...base, totpEnabledAt: new Date() });
    const web: any = await service.loginWithTotp({ challengeToken: 'chal', code: '123456' }, '1.2.3.4');
    expect(totp.completeLogin).toHaveBeenCalledWith({ challengeToken: 'chal', code: '123456' }, '1.2.3.4');
    expect(web.token).toBe('session-token');
    expect(web.user.id).toBe('u1');
    expect(web.user.password).toBeUndefined();
  });

  it('loginWithTotp propagates a refusal (bad code) without a session', async () => {
    totp.completeLogin.mockRejectedValue(Object.assign(new Error('nope'), { status: 401 }));
    await expect(service.loginWithTotp({ challengeToken: 'chal', code: '000000' })).rejects.toThrow('nope');
  });
});

describe('PhoneAuthService.verify — OTP cannot bypass an admin authenticator', () => {
  it('refuses a phone-code sign-in to an admin who enabled two-factor', async () => {
    const prisma: any = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', role: 'ADMIN', totpEnabledAt: new Date(), loginPhone: '+201000000000' }) },
    };
    const auth: any = { sessionFor: jest.fn() };
    const svc: any = Object.create(PhoneAuthService.prototype);
    Object.assign(svc, { prisma, auth, logger: { warn: jest.fn() }, reviewLogin: undefined, consume: jest.fn().mockResolvedValue(undefined) });
    await expect(svc.verify('+201000000000', '123456', undefined, new Date())).rejects.toMatchObject({ status: 403 });
    expect(auth.sessionFor).not.toHaveBeenCalled();
  });
});
