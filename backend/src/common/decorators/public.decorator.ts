import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route or controller as public so the global JWT guard skips
 * authentication for it. Use sparingly and only for truly anonymous endpoints
 * (e.g. login, register, health checks, public webhooks).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
