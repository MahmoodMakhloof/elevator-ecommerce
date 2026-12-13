import { applyDecorators, createParamDecorator, ExecutionContext, SetMetadata, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { IntegrationAuthGuard } from './integration-auth.guard';
import type { IntegrationScope } from './integration-scopes';
import { INTEGRATION_SCOPES_KEY, IntegrationPrincipal } from './integration.types';

/**
 * Marks a route as machine-to-machine: authenticated by an integration API key
 * (`Authorization: Bearer mtr_…`) holding every listed scope.
 *
 * It is the ONLY way onto an integration route, and it does three things together
 * so they cannot be applied half-way:
 *  - @Public(): the global user-JWT guard skips the route (a key is not a JWT);
 *  - IntegrationAuthGuard: key check, per-client rate limit, scopes, audit row;
 *  - @SkipThrottle(): the per-IP limiter does not apply (many ERPs share an egress IP);
 *    the per-client limit does instead.
 * Put it on each handler (not the class). A handler without scopes is refused.
 */
export const IntegrationScopes = (...scopes: IntegrationScope[]) =>
  applyDecorators(SetMetadata(INTEGRATION_SCOPES_KEY, scopes), Public(), SkipThrottle(), UseGuards(IntegrationAuthGuard));

/** The authenticated integration client of the current request (set by IntegrationAuthGuard). */
export const CurrentIntegrationClient = createParamDecorator((_data: unknown, ctx: ExecutionContext): IntegrationPrincipal => {
  return ctx.switchToHttp().getRequest().integrationClient;
});
