import {
  SelectionLine,
  SupplierCandidate,
  evaluateCandidate,
  rankLine,
  rankSuppliersForGroup,
  selectSuppliers,
} from "./supplier-selection";
import { toCandidate } from "./supplier-selector";

const policy = { reliabilityMin: 30, staleDays: 30, now: Date.parse("2026-12-04T00:00:00Z") };

const cand = (over: Partial<SupplierCandidate> & { supplierId: string }): SupplierCandidate => ({
  itemId: "a",
  listingPrice: 100,
  stock: 10,
  reservedStock: 0,
  isActive: true,
  isVerified: true,
  reliabilityScore: 100,
  overCreditLimit: false,
  coversDestination: true,
  supplierScore: 50,
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

const line = (over: Partial<SelectionLine> = {}): SelectionLine => ({
  lineId: "oi1",
  itemId: "a",
  quantity: 2,
  pricedSupplierId: "P",
  pricedSupplierPrice: 100,
  ceiling: 130,
  reservedSupplierId: null,
  ...over,
});

describe("selectSuppliers — priced supplier first", () => {
  it("keeps the line on the priced supplier even when a fallback is cheaper", () => {
    const r = selectSuppliers([line()], [cand({ supplierId: "P", listingPrice: 100 }), cand({ supplierId: "F", listingPrice: 90 })], policy);
    expect(r.decisions[0]).toEqual(expect.objectContaining({ supplierId: "P", reason: "PRICED", unitCost: 100, needsSourcing: false }));
    expect(r.groups).toEqual([{ supplierId: "P", lineIds: ["oi1"], itemIds: ["a"], reason: "PRICED" }]);
  });

  it("pays the priced supplier min(checkout price, current listing)", () => {
    const raised = selectSuppliers([line()], [cand({ supplierId: "P", listingPrice: 120 })], policy);
    expect(raised.decisions[0].unitCost).toBe(100);
    const lowered = selectSuppliers([line()], [cand({ supplierId: "P", listingPrice: 95 })], policy);
    expect(lowered.decisions[0].unitCost).toBe(95);
  });

  it("honours the persisted checkout decision (reservation) while it stays eligible", () => {
    const l = line({ reservedSupplierId: "F" });
    const r = selectSuppliers(
      [l],
      [cand({ supplierId: "P", listingPrice: 100 }), cand({ supplierId: "F", listingPrice: 110, stock: 2, reservedStock: 2 })],
      policy,
    );
    // F's 2 reserved units are this line's own reservation.
    expect(r.decisions[0]).toEqual(expect.objectContaining({ supplierId: "F", reason: "FALLBACK", unitCost: 110 }));
  });

  it("a reservation that no longer passes the gates falls back to the priced supplier", () => {
    const l = line({ reservedSupplierId: "F" });
    const r = selectSuppliers(
      [l],
      [cand({ supplierId: "P" }), cand({ supplierId: "F", reliabilityScore: 10 })],
      policy,
    );
    expect(r.decisions[0]).toEqual(expect.objectContaining({ supplierId: "P", reason: "PRICED" }));
  });
});

describe("selectSuppliers — the one fallback", () => {
  it("priced supplier out of stock → next cheapest eligible supplier", () => {
    const r = selectSuppliers(
      [line()],
      [
        cand({ supplierId: "P", stock: 1 }),
        cand({ supplierId: "F2", listingPrice: 120 }),
        cand({ supplierId: "F1", listingPrice: 110 }),
      ],
      policy,
    );
    expect(r.decisions[0]).toEqual(expect.objectContaining({ supplierId: "F1", reason: "FALLBACK", unitCost: 110 }));
    expect(r.decisions[0].skipped).toEqual([{ supplierId: "P", skip: "NO_STOCK" }]);
  });

  it("units reserved by other checkouts are not available", () => {
    const r = selectSuppliers([line()], [cand({ supplierId: "P", stock: 3, reservedStock: 2 }), cand({ supplierId: "F" })], policy);
    expect(r.decisions[0].supplierId).toBe("F");
  });

  it("fallback order: cost, then a supplier already in the order, then reliability, then score, then id", () => {
    const lines = [
      line({ lineId: "oi1", itemId: "a", pricedSupplierId: "S" }),
      line({ lineId: "oi2", itemId: "b", pricedSupplierId: "Q", pricedSupplierPrice: 50 }),
    ];
    const r = selectSuppliers(
      lines,
      [
        cand({ supplierId: "S", itemId: "a" }),
        cand({ supplierId: "Q", itemId: "b", stock: 0 }),
        cand({ supplierId: "A", itemId: "b", listingPrice: 60, reliabilityScore: 100 }),
        cand({ supplierId: "S", itemId: "b", listingPrice: 60, reliabilityScore: 70 }),
      ],
      policy,
    );
    // A and S cost the same; S already ships line a → one shipment fewer.
    expect(r.decisions[1]).toEqual(expect.objectContaining({ supplierId: "S", reason: "FALLBACK" }));
    expect(r.groups).toEqual([{ supplierId: "S", lineIds: ["oi1", "oi2"], itemIds: ["a", "b"], reason: "FALLBACK" }]);
  });

  it("equal cost and no supplier in the order yet: higher reliability, then fresher/higher score, then id", () => {
    const l = line({ pricedSupplierId: null });
    const byRel = rankLine(l, [cand({ supplierId: "X", reliabilityScore: 80 }), cand({ supplierId: "Y", reliabilityScore: 95 })], policy);
    expect(byRel.eligible.map((e) => e.supplierId)).toEqual(["Y", "X"]);
    const byScore = rankLine(
      l,
      [cand({ supplierId: "X", supplierScore: 90, updatedAt: "2026-01-01T00:00:00Z" }), cand({ supplierId: "Y", supplierScore: 60 })],
      policy,
    );
    // X is stale (score halved to 45) → Y.
    expect(byScore.eligible.map((e) => e.supplierId)).toEqual(["Y", "X"]);
    const byId = rankLine(l, [cand({ supplierId: "Z" }), cand({ supplierId: "B" })], policy);
    expect(byId.eligible.map((e) => e.supplierId)).toEqual(["B", "Z"]);
  });

  it("skips a supplier whose destination is out of coverage", () => {
    const r = selectSuppliers([line()], [cand({ supplierId: "P", coversDestination: false }), cand({ supplierId: "F", listingPrice: 120 })], policy);
    expect(r.decisions[0].supplierId).toBe("F");
    expect(r.decisions[0].skipped).toEqual([{ supplierId: "P", skip: "OUT_OF_COVERAGE" }]);
  });

  it("skips an unreliable supplier and one over its credit limit", () => {
    const r = selectSuppliers(
      [line()],
      [
        cand({ supplierId: "P", reliabilityScore: 29 }),
        cand({ supplierId: "C", listingPrice: 90, overCreditLimit: true }),
        cand({ supplierId: "F", listingPrice: 125 }),
      ],
      policy,
    );
    expect(r.decisions[0].supplierId).toBe("F");
    expect(r.decisions[0].skipped).toEqual([
      { supplierId: "P", skip: "LOW_RELIABILITY" },
      { supplierId: "C", skip: "CREDIT_LIMIT" },
    ]);
  });

  it("never picks a supplier costing more than the line's price, nor an inactive or excluded one", () => {
    const r = selectSuppliers(
      [line({ pricedSupplierId: null })],
      [
        cand({ supplierId: "Hi", listingPrice: 131 }),
        cand({ supplierId: "Off", isVerified: false, listingPrice: 50 }),
        cand({ supplierId: "Ex", listingPrice: 40 }),
        cand({ supplierId: "Ok", listingPrice: 130 }),
      ],
      { ...policy, excludeSupplierIds: ["Ex"] },
    );
    expect(r.decisions[0].supplierId).toBe("Ok");
  });
});

describe("selectSuppliers — needs sourcing", () => {
  it("no eligible supplier → NEEDS_SOURCING with the best hard-eligible supplier as the stock hold", () => {
    const r = selectSuppliers(
      [line()],
      [cand({ supplierId: "P", reliabilityScore: 10 }), cand({ supplierId: "F", coversDestination: false, listingPrice: 90 })],
      policy,
    );
    expect(r.decisions[0]).toEqual(expect.objectContaining({ supplierId: null, reason: null, needsSourcing: true, holdSupplierId: "P", holdUnitCost: 100 }));
    expect(r.groups).toEqual([]);
    expect(r.needsSourcing.map((d) => d.lineId)).toEqual(["oi1"]);
  });

  it("nobody even passes the hard gates → no hold", () => {
    const r = selectSuppliers([line()], [cand({ supplierId: "P", stock: 0 })], policy);
    expect(r.decisions[0]).toEqual(expect.objectContaining({ needsSourcing: true, holdSupplierId: null }));
  });

  it("no listing at all → needs sourcing", () => {
    expect(selectSuppliers([line()], [], policy).needsSourcing).toHaveLength(1);
  });
});

describe("rankSuppliersForGroup — one supplier for a whole sub-order", () => {
  const lines = [line({ lineId: "oi1", itemId: "a" }), line({ lineId: "oi2", itemId: "b", pricedSupplierPrice: 40, ceiling: 60 })];
  it("priced supplier of every line first, then cheapest total; partial suppliers are left out", () => {
    const ranked = rankSuppliersForGroup(
      lines,
      [
        cand({ supplierId: "P", itemId: "a" }),
        cand({ supplierId: "P", itemId: "b", listingPrice: 40 }),
        cand({ supplierId: "F", itemId: "a", listingPrice: 90 }),
        cand({ supplierId: "F", itemId: "b", listingPrice: 35 }),
        cand({ supplierId: "Half", itemId: "a", listingPrice: 1 }),
      ],
      policy,
    );
    expect(ranked.map((g) => [g.supplierId, g.reason, g.totalCost])).toEqual([
      ["P", "PRICED", 280],
      ["F", "FALLBACK", 250],
    ]);
  });

  it("soft-gated suppliers stay assignable (admin override); hard-gated ones are not", () => {
    const ranked = rankSuppliersForGroup(
      lines,
      [
        cand({ supplierId: "U", itemId: "a", reliabilityScore: 5 }),
        cand({ supplierId: "U", itemId: "b", listingPrice: 40 }),
        cand({ supplierId: "N", itemId: "a", stock: 0 }),
        cand({ supplierId: "N", itemId: "b", listingPrice: 40 }),
      ],
      policy,
    );
    expect(ranked.map((g) => [g.supplierId, g.eligible, g.assignable, g.skips])).toEqual([
      ["U", false, true, ["LOW_RELIABILITY"]],
      ["N", false, false, ["NO_STOCK"]],
    ]);
  });
});

describe("toCandidate (listing row → candidate)", () => {
  const row = (supplier: any) => ({ id: "l1", itemId: "a", supplierId: "S", supplierPrice: "100.0000", stock: 4, reservedStock: 1, supplier });
  it("coverage: only an explicitly switched-off zone is out of coverage", () => {
    expect(toCandidate(row({ isActive: true, isVerified: true, sections: [] }), "z1", 30000).coversDestination).toBe(true);
    expect(toCandidate(row({ isActive: true, isVerified: true, sections: [{ sectionId: "z1", isActive: false }] }), "z1", 30000).coversDestination).toBe(false);
    expect(toCandidate(row({ isActive: true, isVerified: true, sections: [{ sectionId: "z1", isActive: true }] }), "z1", 30000).coversDestination).toBe(true);
  });
  it("credit limit: own limit, 0 = unlimited, else the default", () => {
    expect(toCandidate(row({ isActive: true, isVerified: true, commissionBalance: 500, creditLimit: 400 }), null, 30000).overCreditLimit).toBe(true);
    expect(toCandidate(row({ isActive: true, isVerified: true, commissionBalance: 99999, creditLimit: 0 }), null, 30000).overCreditLimit).toBe(false);
    expect(toCandidate(row({ isActive: true, isVerified: true, commissionBalance: 30000 }), null, 30000).overCreditLimit).toBe(true);
  });
  it("a missing supplier relation is never active", () => {
    const c = toCandidate({ id: "l", itemId: "a", supplierId: "S", supplierPrice: 1, stock: 1 }, null, 0);
    expect(evaluateCandidate(line({ quantity: 1 }), c, policy).skip).toBe("INACTIVE");
  });
});
