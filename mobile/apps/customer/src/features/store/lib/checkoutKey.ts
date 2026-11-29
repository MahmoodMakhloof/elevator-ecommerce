/**
 * OWNER: agent "customer-store".
 * One idempotency key per checkout attempt (same rules as the web's
 * lib/checkout/checkout-key): a retry of the same request after a timeout
 * reuses the key so the server answers with the order it already placed;
 * anything that changes the request gets a new key.
 */

export interface CheckoutAttempt {
  key: string;
  signature: string;
}

export function checkoutSignature(request: unknown): string {
  return JSON.stringify(request, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v,
  );
}

function newKey(): string {
  // 16–100 url-safe characters (backend CHECKOUT_KEY_PATTERN); crypto.randomUUID
  // is not guaranteed on every Hermes build, so build one from time + randomness.
  const rand = () => Math.random().toString(36).slice(2, 10);
  return `app-${Date.now().toString(36)}-${rand()}${rand()}`;
}

export function keyForAttempt(previous: CheckoutAttempt | null, signature: string): CheckoutAttempt {
  if (previous && previous.signature === signature) return previous;
  return { key: newKey(), signature };
}
