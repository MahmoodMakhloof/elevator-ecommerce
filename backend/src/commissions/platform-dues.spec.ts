import { Decimal } from "../common/money.util";
import { computePlatformDues } from "./platform-dues";

/**
 * The single-margin rule (owner decision 2026-09-15): what a trader lists is
 * their dues in full, and the platform's cut is the customer-side spread and
 * nothing else. Every accrual path — sub-order, project order, cabin order,
 * and the copy in delivery-notes — funnels through this one function so they
 * cannot drift apart again. These tests pin its contract so a "helpful"
 * change here cannot quietly reintroduce the June double charge.
 */
describe("computePlatformDues", () => {
  it("bills exactly the price spread and nothing on top", () => {
    const dues = computePlatformDues(75);
    expect(dues.priceMargin.toNumber()).toBe(75);
    expect(dues.supplierCommission.toNumber()).toBe(0);
    expect(dues.margin.toNumber()).toBe(75);
  });

  it("the reported case: listed at 1500, sold at 1575 → dues are 75, never 150", () => {
    const dues = computePlatformDues(1575 - 1500);
    expect(dues.margin.toNumber()).toBe(75);
    expect(dues.margin.plus(dues.supplierCommission).toNumber()).toBe(75);
  });

  it("returns Decimals rounded to the piastre, half-up", () => {
    expect(computePlatformDues("12.345").margin).toBeInstanceOf(Decimal);
    expect(computePlatformDues("12.345").margin.toString()).toBe("12.35");
    expect(computePlatformDues(new Decimal("0.004")).margin.toString()).toBe("0");
  });

  it("accepts number, string and Decimal inputs identically", () => {
    const fromNumber = computePlatformDues(19.99).margin.toString();
    const fromString = computePlatformDues("19.99").margin.toString();
    const fromDecimal = computePlatformDues(new Decimal("19.99")).margin.toString();
    expect(fromString).toBe(fromNumber);
    expect(fromDecimal).toBe(fromNumber);
  });

  it("passes a negative spread through unchanged so the caller can refuse to accrue", () => {
    // Callers throw on a negative margin; this helper must not mask it as 0.
    expect(computePlatformDues(-5).margin.toNumber()).toBe(-5);
    expect(computePlatformDues(-5).priceMargin.isNegative()).toBe(true);
  });

  it("owes nothing when sold exactly at the supplier price", () => {
    const dues = computePlatformDues(0);
    expect(dues.margin.isZero()).toBe(true);
    expect(dues.supplierCommission.isZero()).toBe(true);
  });
});
