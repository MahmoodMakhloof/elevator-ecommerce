import 'reflect-metadata';
import { AdminSearchConsoleController } from './search-console.controller';

describe('Search Console permissions', () => {
  it('is ADMIN-only behind JWT + roles guards', () => {
    expect(Reflect.getMetadata('roles', AdminSearchConsoleController)).toEqual(['ADMIN']);
    const guards = Reflect.getMetadata('__guards__', AdminSearchConsoleController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });
});
