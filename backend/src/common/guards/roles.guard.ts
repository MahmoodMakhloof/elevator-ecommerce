import { Injectable, CanActivate, ExecutionContext, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { MEMBER_ACTION_KEY, resolveActingMember } from '../../business/member-access';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @Optional() private prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const declaredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const action = this.reflector.getAllAndOverride<string>(MEMBER_ACTION_KEY, [context.getHandler(), context.getClass()]);
    if (!declaredRoles && !action) {
      return true;
    }
    const req = context.switchToHttp().getRequest();
    const { user } = req;
    if (!declaredRoles && !user) {
      return true;
    }
    if (!user || user.isActive === false) {
      return false;
    }
    // No @Roles: open to every signed-in role; @MemberAccess only adds the member path.
    const requiredRoles = declaredRoles ?? ['TRADER', 'CABIN_MANUFACTURER'];
    const roleOk = !declaredRoles || requiredRoles.some((role) => user.role === role);

    // Team members (business-account/member-access.ts): a CUSTOMER account with
    // an ACTIVE SALES/ACCOUNTS membership may use an endpoint marked
    // @MemberAccess(action) for the business it acts for. Tried when its own
    // role is refused, or when it names a business (X-Business-Id) on an
    // endpoint customers may also call. Accounts that own a business never
    // take this path.
    const requestedBusinessId = headerValue(req.headers?.['x-business-id']);
    if (!action || !this.prisma || user.traderProfile || (roleOk && !requestedBusinessId)) {
      return roleOk;
    }
    const allowedAccountRoles = requiredRoles.filter((r) => r === 'TRADER' || r === 'CABIN_MANUFACTURER');
    const acting = await resolveActingMember(this.prisma, user, requestedBusinessId, action, allowedAccountRoles);
    if (!acting) return roleOk;
    req.user = acting.user;
    req.business = acting.business;
    return true;
  }
}

function headerValue(v: unknown): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === 'string' && s.trim() ? s.trim() : undefined;
}
