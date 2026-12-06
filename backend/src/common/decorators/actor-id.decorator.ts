import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { actorIdOf } from '../../business/member-access';

/**
 * The user who really performed the request: the acting team member when a
 * member used an owner endpoint (@MemberAccess), else the signed-in user. For
 * "who changed it" fields only; ownership keeps @CurrentUser('id').
 */
export const ActorId = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  return actorIdOf(ctx.switchToHttp().getRequest()?.user);
});
