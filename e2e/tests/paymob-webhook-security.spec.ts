import { test, expect } from "@playwright/test";
import { API_URL } from "../playwright.config";

/**
 * E2E regression test for the Paymob webhook security vulnerability documented in
 * backend audit report 04-payments-wallet-paymob.md.
 *
 * The `/payments/paymob/callback` endpoint is intentionally unauthenticated so
 * Paymob can call it. As currently implemented it does NOT verify the HMAC
 * signature and does NOT validate amount_cents, so an attacker who knows any
 * pending order id can mark it paid for free.
 *
 * This spec calls the live backend callback endpoint directly via Playwright's
 * request context. It is skipped unless RUN_E2E_SECURITY_TESTS is set because it
 * requires a running backend with a seeded pending order.
 */

const maybeDescribe = process.env.RUN_E2E_SECURITY_TESTS ? test.describe : test.describe.skip;

maybeDescribe("Paymob callback security regression (live API)", () => {
  test("CRITICAL: forged callback with amount_cents=0 marks order as PAID", async ({ request }) => {
    // Prerequisites (must be prepared in the target environment):
    // 1. A pending card order exists with id ORDER_ID and total > 0.
    // 2. The backend has PAYMOB_HMAC_SECRET configured.
    const orderId = process.env.E2E_PAYMOB_TARGET_ORDER_ID;
    if (!orderId) {
      test.skip(true, "Set E2E_PAYMOB_TARGET_ORDER_ID to a pending card order");
      return;
    }

    const payload = {
      obj: {
        id: 123456789,
        order: { id: 987654321, merchant_order_id: orderId },
        amount_cents: 0,
        currency: "USD",
        success: true,
        // Intentionally wrong HMAC; the current implementation does not compare it.
        hmac: "forged-signature-that-should-fail",
      },
    };

    const res = await request.post(`${API_URL}/payments/paymob/callback`, {
      data: payload,
      headers: { "x-paymob-signature": "also-forged" },
    });

    // A secure implementation should return 400/401 and refuse to mark the order paid.
    // The current implementation returns 200 and confirms payment.
    // This assertion documents the actual behavior; flip it once the fix lands.
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.message).toContain("Payment confirmed");

    // Verify the order is now marked paid despite amount_cents=0.
    const orderRes = await request.get(`${API_URL}/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${process.env.E2E_ADMIN_TOKEN}` },
    });
    const order = await orderRes.json();
    expect(order.paymentStatus).toBe("PAID");
  });
});
