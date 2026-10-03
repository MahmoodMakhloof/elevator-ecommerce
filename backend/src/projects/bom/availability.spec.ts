import { lineCandidates, pickAvailable } from "./availability";

const L = (itemId: string, supplierId: string, stock: number, supplierPrice = 100) =>
  ({ itemId, supplierId, stock, supplierPrice, leadTimeDays: 3 });

describe("lineCandidates", () => {
  it("uses stored candidates when not pinned", () => {
    expect(lineCandidates({ itemId: "a", candidateItemIds: ["a", "b"], customerPinned: false })).toEqual(["a", "b"]);
  });
  it("customer pin wins over candidates", () => {
    expect(lineCandidates({ itemId: "x", candidateItemIds: ["a", "b"], customerPinned: true })).toEqual(["x"]);
  });
  it("legacy line without candidates falls back to itemId", () => {
    expect(lineCandidates({ itemId: "a", candidateItemIds: null, customerPinned: false })).toEqual(["a"]);
    expect(lineCandidates({ itemId: null, candidateItemIds: null, customerPinned: false })).toEqual([]);
  });
  it("ignores malformed stored JSON", () => {
    expect(lineCandidates({ itemId: "a", candidateItemIds: "oops", customerPinned: false })).toEqual(["a"]);
  });
});

describe("pickAvailable", () => {
  it("takes the first candidate with enough stock, cheapest listing", () => {
    const pick = pickAvailable(["a", "b"], [L("a", "s1", 1), L("b", "s2", 10, 90), L("b", "s3", 10, 80)], 4);
    expect(pick).toEqual({ itemId: "b", status: "AVAILABLE", supplierId: "s3" });
  });
  it("prefers earlier candidates even if pricier", () => {
    expect(pickAvailable(["a", "b"], [L("a", "s1", 5, 500), L("b", "s2", 5, 1)], 2).itemId).toBe("a");
  });
  it("falls back to first candidate with any listing → NEEDS_FOLLOW_UP", () => {
    expect(pickAvailable(["a", "b"], [L("b", "s2", 1)], 4)).toEqual({ itemId: "b", status: "NEEDS_FOLLOW_UP", supplierId: "s2" });
  });
  it("no listing at all → UNAVAILABLE keeping the first candidate", () => {
    expect(pickAvailable(["a", "b"], [], 1)).toEqual({ itemId: "a", status: "UNAVAILABLE" });
    expect(pickAvailable([], [], 1)).toEqual({ itemId: null, status: "UNAVAILABLE" });
  });
});
