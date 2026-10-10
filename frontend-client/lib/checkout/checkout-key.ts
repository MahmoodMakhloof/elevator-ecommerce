/**
 * One idempotency key per checkout attempt.
 *
 * The key is reused for every retry of the same request (a timeout, a lost
 * response, a double click), so the server can answer a retry with the order
 * it already placed instead of placing — and reserving stock for — another.
 * Anything that changes the request (cart, quantities, address, payment
 * choice) makes it a new purchase and gets a new key.
 */
export interface CheckoutAttempt {
  key: string;
  signature: string;
}

export function checkoutSignature(request: unknown): string {
  return JSON.stringify(request, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v,
  );
}

export function keyForAttempt(
  previous: CheckoutAttempt | null,
  signature: string,
  generate: () => string = defaultKey,
): CheckoutAttempt {
  if (previous && previous.signature === signature) return previous;
  return { key: generate(), signature };
}

function defaultKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Old browsers: still 16+ url-safe characters, unique enough per attempt.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
