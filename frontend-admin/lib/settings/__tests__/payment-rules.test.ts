import { test } from "node:test";
import assert from "node:assert/strict";
import { depositExample, isValidInstapayLink } from "../payment-rules";

test("the live example uses a 10,000 EGP order", () => {
  assert.deepEqual(depositExample(25), { orderTotal: 10000, deposit: 2500, balance: 7500 });
  assert.deepEqual(depositExample("30"), { orderTotal: 10000, deposit: 3000, balance: 7000 });
});

test("no example for a percent the API would refuse", () => {
  for (const bad of [0, 100, -5, "", "abc", 150]) assert.equal(depositExample(bad as any), null);
});

test("InstaPay link check mirrors the backend", () => {
  assert.equal(isValidInstapayLink("https://ipn.eg/S/montra/instapay/AbC123"), true);
  assert.equal(isValidInstapayLink("https://pay.instapay.com.eg/x"), true);
  for (const bad of ["", "http://ipn.eg/S/x", "javascript:alert(1)", "https://ipn.eg.evil.com/x", "https://ipn.eg@evil.com/x", "https://ipn.eg:8443/x"]) {
    assert.equal(isValidInstapayLink(bad), false, bad);
  }
});
