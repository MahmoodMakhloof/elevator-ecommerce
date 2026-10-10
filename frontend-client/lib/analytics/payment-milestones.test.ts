import { describe, expect, it, vi } from "vitest";
import { reachedMilestones, trackPaymentMilestones } from "./payment-milestones";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

const base = { id: "o1", orderNumber: "ORD-1", total: 1000, depositAmount: 300 };

describe("payment milestones", () => {
  it("a freshly placed (unpaid) order is no sale", () => {
    expect(reachedMilestones({ ...base, status: "PENDING", paymentStatus: "PENDING", depositStatus: "PENDING", depositPercent: 1 })).toEqual([]);
  });

  it("a confirmed full transfer is the purchase", () => {
    expect(reachedMilestones({ ...base, status: "CONFIRMED", paymentStatus: "PAID", depositStatus: "CONFIRMED", depositPercent: 1 })).toEqual(["purchase"]);
  });

  it("a confirmed deposit is deposit_received until the balance is paid", () => {
    const dep = { ...base, status: "CONFIRMED", depositStatus: "CONFIRMED", depositPercent: 0.3 };
    expect(reachedMilestones({ ...dep, paymentStatus: "PENDING" })).toEqual(["deposit_received"]);
    expect(reachedMilestones({ ...dep, status: "DELIVERED", paymentStatus: "PAID" })).toEqual(["deposit_received", "purchase"]);
  });

  it("cancelled and waived orders report nothing", () => {
    expect(reachedMilestones({ ...base, status: "CANCELLED", paymentStatus: "PAID", depositStatus: "CONFIRMED", depositPercent: 1 })).toEqual([]);
    expect(reachedMilestones({ ...base, status: "CONFIRMED", paymentStatus: "PENDING", depositStatus: "WAIVED", depositPercent: 0.3 })).toEqual([]);
  });

  it("reports each milestone once, without customer data", () => {
    const store = memory();
    const track = vi.fn();
    const order = { ...base, status: "CONFIRMED", paymentStatus: "PAID", depositStatus: "CONFIRMED", depositPercent: 1 };
    expect(trackPaymentMilestones(order, store, track)).toEqual(["purchase"]);
    expect(trackPaymentMilestones(order, store, track)).toEqual([]);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track.mock.calls[0][1]).toEqual({ transaction_id: "ORD-1", currency: "EGP", value: 1000 });
  });

  it("never throws when tracking or storage fails", () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => undefined };
    const order = { ...base, status: "CONFIRMED", paymentStatus: "PAID", depositStatus: "CONFIRMED", depositPercent: 1 };
    expect(() => trackPaymentMilestones(order, broken)).not.toThrow();
  });
});
