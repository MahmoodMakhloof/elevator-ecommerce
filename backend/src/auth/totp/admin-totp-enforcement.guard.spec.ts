import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { randomBytes } from 'crypto';
import { AdminTotpEnforcementGuard, ADMIN_TOTP_REQUIRED_KEY } from './admin-totp-enforcement.guard';
import { ALLOW_TOTP_ENROLLMENT_KEY } from './allow-totp-enrollment.decorator';
import { getSettingDefinition } from '../../settings/settings-registry';

function ctx(user: any, allow = false): ExecutionContext {
  const handler = () => undefined;
  if (allow) Reflect.defineMetadata(ALLOW_TOTP_ENROLLMENT_KEY, true, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('AdminTotpEnforcementGuard (security.adminTotpRequired)', () => {
  const OLD = process.env.TOTP_ENCRYPTION_KEY;
  let setting: string | undefined;
  let guard: AdminTotpEnforcementGuard;
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => (setting === undefined ? [] : [{ key: ADMIN_TOTP_REQUIRED_KEY, value: setting }])) },
  };
  const admin = { id: 'a', role: 'ADMIN', totpEnabledAt: null };

  beforeEach(() => {
    setting = undefined;
    process.env.TOTP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
    guard = new AdminTotpEnforcementGuard(new Reflector(), prisma);
  });
  afterAll(() => {
    if (OLD === undefined) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = OLD;
  });

  it('is registered with default OFF', () => {
    const def = getSettingDefinition(ADMIN_TOTP_REQUIRED_KEY)!;
    expect(def.type).toBe('boolean');
    expect(def.defaultValue).toBe('0');
    expect(def.labelEn && def.descriptionEn).toBeTruthy();
  });

  it('setting off (default): nobody is restricted', async () => {
    await expect(guard.canActivate(ctx(admin))).resolves.toBe(true);
  });

  it('setting on: an unenrolled ADMIN is refused 403 TOTP_ENROLLMENT_REQUIRED on ordinary routes', async () => {
    setting = '1';
    const err: any = await guard.canActivate(ctx(admin)).catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.getResponse()).toMatchObject({ error: 'TOTP_ENROLLMENT_REQUIRED' });
  });

  it('setting on: the enrolment routes stay open (the admin can always enrol — no lockout)', async () => {
    setting = '1';
    await expect(guard.canActivate(ctx(admin, true))).resolves.toBe(true);
  });

  it('setting on: an enrolled admin, and non-admin roles, are unaffected', async () => {
    setting = '1';
    await expect(guard.canActivate(ctx({ ...admin, totpEnabledAt: new Date() }))).resolves.toBe(true);
    await expect(guard.canActivate(ctx({ id: 'c', role: 'CUSTOMER', totpEnabledAt: null }))).resolves.toBe(true);
    await expect(guard.canActivate(ctx({ id: 't', role: 'TRADER', totpEnabledAt: null }))).resolves.toBe(true);
    await expect(guard.canActivate(ctx(undefined))).resolves.toBe(true); // public route
  });

  it('setting on but NO encryption key configured: does not enforce (would lock admins out)', async () => {
    setting = '1';
    delete process.env.TOTP_ENCRYPTION_KEY;
    await expect(guard.canActivate(ctx(admin))).resolves.toBe(true);
  });

  it('a failed settings read fails open (default off)', async () => {
    prisma.systemSetting.findMany.mockRejectedValueOnce(new Error('db down'));
    await expect(guard.canActivate(ctx(admin))).resolves.toBe(true);
  });

  it('"true" is accepted as on as well as "1"', async () => {
    setting = 'true';
    await expect(guard.canActivate(ctx(admin))).rejects.toBeInstanceOf(ForbiddenException);
  });
});
