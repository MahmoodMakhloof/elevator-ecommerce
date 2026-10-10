import { describe, expect, it } from "vitest";
import { checkoutSignature, keyForAttempt } from "./checkout-key";

describe("checkout idempotency key", () => {
  const req = { items: [{ itemId: "a", quantity: 1 }], shippingAddress: { city: "Cairo", street: "1" } };

  it("a retry of the same request keeps its key", () => {
    let n = 0;
    const gen = () => `key-${++n}-xxxxxxxxxxxxxxxx`;
    const first = keyForAttempt(null, checkoutSignature(req), gen);
    const retry = keyForAttempt(first, checkoutSignature({ ...req }), gen);
    expect(retry.key).toBe(first.key);
  });

  it("key order in the address does not make a new attempt", () => {
    const a = checkoutSignature({ shippingAddress: { city: "Cairo", street: "1" } });
    const b = checkoutSignature({ shippingAddress: { street: "1", city: "Cairo" } });
    expect(a).toBe(b);
  });

  it("a changed cart is a new operation with a new key", () => {
    let n = 0;
    const gen = () => `key-${++n}-xxxxxxxxxxxxxxxx`;
    const first = keyForAttempt(null, checkoutSignature(req), gen);
    const changed = keyForAttempt(first, checkoutSignature({ ...req, items: [{ itemId: "a", quantity: 2 }] }), gen);
    expect(changed.key).not.toBe(first.key);
  });

  it("default keys satisfy the server pattern", () => {
    const { key } = keyForAttempt(null, "sig");
    expect(key).toMatch(/^[A-Za-z0-9_-]{16,100}$/);
  });
});
