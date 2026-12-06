import { describe, expect, it } from "vitest";
import { CABIN_FLOORS, cabinFloor, cabinNeedsInstaller } from "./floors";

describe("cabin order floors", () => {
  it("ends at delivery: the factory does not install", () => {
    expect(CABIN_FLOORS.map((f) => f.ar)).toEqual(["التصميم", "العربون", "التصنيع", "الشحن", "الاستلام"]);
    expect(CABIN_FLOORS[CABIN_FLOORS.length - 1].en).toBe("Delivered");
  });

  it("maps the real order fields to a floor", () => {
    expect(cabinFloor({ status: "PENDING", depositStatus: "PENDING" })).toBe(1);
    expect(cabinFloor({ status: "PENDING", depositStatus: "RECEIPT_SUBMITTED" })).toBe(1);
    expect(cabinFloor({ status: "PENDING", depositStatus: "CONFIRMED" })).toBe(2);
    expect(cabinFloor({ status: "PROCESSING", depositStatus: "CONFIRMED" })).toBe(2);
    expect(cabinFloor({ status: "SHIPPED", depositStatus: "CONFIRMED" })).toBe(3);
    expect(cabinFloor({ status: "DELIVERED", depositStatus: "SETTLED" })).toBe(5);
  });

  it("shows no floors for cancelled or unknown orders", () => {
    expect(cabinFloor({ status: "CANCELLED", depositStatus: "REFUNDED" })).toBe(null);
    expect(cabinFloor({ status: "WHATEVER" })).toBe(null);
  });

  it("offers an installer once the cabin is on its way or delivered", () => {
    expect(cabinNeedsInstaller("PROCESSING")).toBe(false);
    expect(cabinNeedsInstaller("SHIPPED")).toBe(true);
    expect(cabinNeedsInstaller("DELIVERED")).toBe(true);
    expect(cabinNeedsInstaller("CANCELLED")).toBe(false);
  });
});
