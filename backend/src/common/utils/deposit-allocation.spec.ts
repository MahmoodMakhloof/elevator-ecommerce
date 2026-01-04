import { allocateDepositAcrossSubOrders, getSubOrderDepositShare } from "./deposit-allocation";

describe("deposit allocation", () => {
  it("distributes deposit proportionally across suborders", () => {
    const subOrders = [
      { id: "s1", total: 100, createdAt: new Date("2024-01-01") },
      { id: "s2", total: 300, createdAt: new Date("2024-01-02") },
    ];

    const allocations = allocateDepositAcrossSubOrders(subOrders, 400, 80);

    expect(allocations.s1).toBeCloseTo(20, 2);
    expect(allocations.s2).toBeCloseTo(60, 2);
    expect(Object.values(allocations).reduce((sum, value) => sum + value, 0)).toBeCloseTo(80, 2);
  });

  it("puts rounding remainder on the last suborder", () => {
    const subOrders = [
      { id: "s1", total: 200, createdAt: new Date("2024-01-01") },
      { id: "s2", total: 200, createdAt: new Date("2024-01-02") },
      { id: "s3", total: 200, createdAt: new Date("2024-01-03") },
    ];

    const allocations = allocateDepositAcrossSubOrders(subOrders, 600, 100);

    expect(allocations.s1).toBeCloseTo(33.33, 2);
    expect(allocations.s2).toBeCloseTo(33.33, 2);
    expect(allocations.s3).toBeCloseTo(33.34, 2);
    expect(Object.values(allocations).reduce((sum, value) => sum + value, 0)).toBeCloseTo(100, 2);
  });

  it("returns zero share when no deposit is present", () => {
    const share = getSubOrderDepositShare(
      "s1",
      [{ id: "s1", total: 150 }],
      150,
      0
    );

    expect(share).toBe(0);
  });
});

