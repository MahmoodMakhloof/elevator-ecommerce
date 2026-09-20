import { SuperAdminGuard } from './super-admin.guard';
import { ExecutionContext } from '@nestjs/common';

function contextFor(user: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('SuperAdminGuard', () => {
  const guard = new SuperAdminGuard();

  it('allows an active admin who carries the superadmin flag', () => {
    expect(
      guard.canActivate(contextFor({ id: 'u1', role: 'ADMIN', isActive: true, isSuperAdmin: true })),
    ).toBe(true);
  });

  it('denies an ordinary admin — the flag is what separates the tiers', () => {
    expect(
      guard.canActivate(contextFor({ id: 'u1', role: 'ADMIN', isActive: true, isSuperAdmin: false })),
    ).toBe(false);
  });

  it('denies an admin whose flag is absent entirely (pre-migration token shape)', () => {
    expect(guard.canActivate(contextFor({ id: 'u1', role: 'ADMIN', isActive: true }))).toBe(false);
  });

  it('denies a non-admin even if the flag is somehow set — role and flag are both required', () => {
    expect(
      guard.canActivate(
        contextFor({ id: 'u1', role: 'TRADER', isActive: true, isSuperAdmin: true }),
      ),
    ).toBe(false);
  });

  it('denies a deactivated superadmin', () => {
    expect(
      guard.canActivate(
        contextFor({ id: 'u1', role: 'ADMIN', isActive: false, isSuperAdmin: true }),
      ),
    ).toBe(false);
  });

  it('denies an unauthenticated request', () => {
    expect(guard.canActivate(contextFor(undefined))).toBe(false);
  });
});
