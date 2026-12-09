import 'reflect-metadata';
import { AdminReferralController, ReferralController } from './referral.controller';

describe('referral permissions', () => {
  it('the admin report, review queue and approve/reject are ADMIN-only behind JWT + roles guards', () => {
    expect(Reflect.getMetadata('roles', AdminReferralController)).toEqual(['ADMIN']);
    const guards = Reflect.getMetadata('__guards__', AdminReferralController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });
  it('"my code" needs a signed-in user and is never public', () => {
    const guards = Reflect.getMetadata('__guards__', ReferralController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard']);
    expect(Reflect.getMetadata('isPublic', ReferralController.prototype.me)).toBeUndefined();
  });
});
