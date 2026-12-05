import { UserThrottleRule } from './user-throttle.guard';

/**
 * One budget for every «تواصل» (contact reveal) endpoint: open-market offers,
 * «اطلب فني» offers, provider profiles and used listings/wanted replies. A
 * reveal hands out a phone number, so it is limited per user per hour (each
 * surface keeps its own bucket). Env-overridable like AUTH_RATE_LIMIT:
 *   REVEAL_RATE_LIMIT        reveals per window (default 30)
 *   REVEAL_RATE_LIMIT_TTL_MS window length      (default 1 hour)
 * Re-opening a number already revealed counts too; 30 an hour is far above
 * what a real buyer needs. docs/OPERATIONS.md «Rate limits».
 */
export const REVEAL_DEFAULT_LIMIT = 30;
export const REVEAL_DEFAULT_TTL_MS = 3_600_000;

function positiveInt(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function revealThrottle(name: string, env: NodeJS.ProcessEnv = process.env): UserThrottleRule {
  return {
    limit: positiveInt(env.REVEAL_RATE_LIMIT, REVEAL_DEFAULT_LIMIT),
    ttl: positiveInt(env.REVEAL_RATE_LIMIT_TTL_MS, REVEAL_DEFAULT_TTL_MS),
    name,
  };
}
