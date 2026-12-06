/**
 * Request-level limits and parsing for the assistant endpoints.
 *
 * Per-user budgets (UserThrottleGuard: counted per signed-in user, per IP for
 * guests) on top of the existing per-IP @Throttle. Env-overridable like the
 * other limits (docs/OPERATIONS.md «Limits»).
 */
import type { UserThrottleRule } from '../../common/throttle/user-throttle.guard';

const positiveInt = (raw: string | undefined, def: number) => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : def;
};

/** Chat turns (each may run up to 5 model calls): 20 per minute per user by default. */
export const CHAT_USER_THROTTLE: UserThrottleRule = {
  name: 'chat',
  limit: positiveInt(process.env.CHAT_RATE_LIMIT, 20),
  ttl: positiveInt(process.env.CHAT_RATE_LIMIT_TTL_MS, 60_000),
};

/** Confirm / cancel taps on assistant action cards. */
export const CHAT_ACTIONS_THROTTLE: UserThrottleRule = {
  name: 'chat-actions',
  limit: positiveInt(process.env.CHAT_ACTIONS_RATE_LIMIT, 10),
  ttl: positiveInt(process.env.CHAT_ACTIONS_RATE_LIMIT_TTL_MS, 60_000),
};

export const CART_FIELD_MAX_LINES = 50;

/**
 * The multipart `cart` field (JSON). Absent → []; malformed → null (400).
 * Same contract as ChatCartLineDto on the JSON endpoint.
 */
export function parseCartField(raw: unknown): { itemId: string; quantity: number }[] | null {
  if (raw === undefined || raw === null || raw === '') return [];
  if (typeof raw !== 'string' || raw.length > 16_000) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length > CART_FIELD_MAX_LINES) return null;
  const out: { itemId: string; quantity: number }[] = [];
  for (const l of parsed) {
    const itemId = (l as { itemId?: unknown })?.itemId;
    const quantity = (l as { quantity?: unknown })?.quantity;
    if (typeof itemId !== 'string' || !itemId || itemId.length > 64) return null;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) return null;
    out.push({ itemId, quantity });
  }
  return out;
}
