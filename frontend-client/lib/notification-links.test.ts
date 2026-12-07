import { describe, expect, it } from "vitest";
import { notificationHref } from "./notification-links";

describe("notificationHref (v10 kinds)", () => {
  it("opens the deal card of a market request", () => {
    expect(notificationHref({ metadata: { partRequestId: "r1", action: "deal" } })).toBe("/market/requests/r1#deal");
    expect(notificationHref({ metadata: { partRequestId: "r1" } })).toBe("/market/requests/r1");
  });
  it("opens the order behind a payment reminder", () => {
    expect(notificationHref({ metadata: { kind: "PAYMENT_DUE", orderId: "o1" } })).toBe("/orders/o1");
    expect(notificationHref({ metadata: { kind: "PAYMENT_DUE", cabinOrderId: "c1" } })).toBe("/cabin-orders/c1");
  });
  it("opens the cabin order of a refund-due notice", () => {
    expect(notificationHref({ metadata: { kind: "CABIN_REFUND_DUE", cabinOrderId: "c1" } })).toBe("/cabin-orders/c1");
  });
  it("opens the wallet for a withdrawal result, not the app path", () => {
    expect(notificationHref({ link: "/account/wallet", metadata: { kind: "WALLET_WITHDRAWAL", withdrawalId: "w1" } })).toBe("/wallet");
  });
});
