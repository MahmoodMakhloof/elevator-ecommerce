import 'reflect-metadata';
import { AdminFaultCodesController, PublicFaultCodesController } from './fault-codes.controller';

describe('fault-code permissions', () => {
  it('the admin controller is ADMIN-only behind JWT + roles guards', () => {
    expect(Reflect.getMetadata('roles', AdminFaultCodesController)).toEqual(['ADMIN']);
    const guards = Reflect.getMetadata('__guards__', AdminFaultCodesController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });
  it('every public read is marked public', () => {
    for (const m of ['brands', 'search', 'paths', 'brand', 'model', 'code'] as const) {
      expect(Reflect.getMetadata('isPublic', PublicFaultCodesController.prototype[m])).toBe(true);
    }
  });
});
