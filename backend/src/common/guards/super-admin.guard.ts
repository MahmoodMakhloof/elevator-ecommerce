import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';

/**
 * Gate for irreversible, system-wide destructive operations (see
 * `src/superadmin`). Deliberately NOT a role: `UserRole` stays as it is so the
 * 91 `@Roles('ADMIN')` decorators and the ~32 hardcoded `role === "ADMIN"`
 * comparisons throughout the services keep working untouched.
 *
 * Both conditions are required. The role alone is every admin; the flag alone
 * would let a compromised trader account through if it were ever set by
 * mistake.
 *
 * `request.user` is rebuilt from the database on every request by JwtStrategy,
 * so revoking the flag takes effect immediately rather than at token expiry.
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest();
    if (!user || user.isActive === false) {
      return false;
    }
    return user.role === 'ADMIN' && user.isSuperAdmin === true;
  }
}
