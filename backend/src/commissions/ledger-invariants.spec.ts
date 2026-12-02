import {
  LEDGER_KEY_MAX,
  ledgerKeys,
  planLedgerAppend,
  reconcileLedger,
} from "./ledger-invariants";

/** Replays planned appends into an in-memory ledger, like the DB writer does. */
function makeLedger() {
  const rows: Array<{ id: string; entryType: string; amount: number; balanceBefore: number; balanceAfter: number; idempotencyKey: string }> = [];
  let cache = 0;
  const append = (inputs: Array<{ entryType: string; amount: number; idempotencyKey: string }>) => {
    const tip = rows.length ? rows[rows.length - 1].balanceAfter : 0;
    const plan = planLedgerAppend(tip, inputs, new Set(rows.map((r) => r.idempotencyKey)));
    for (const e of plan.entries) {
      const input = inputs.find((i) => i.idempotencyKey === e.idempotencyKey)!;
      rows.push({ id: `e${rows.length + 1}`, entryType: input.entryType, ...e });
    }
    cache = Math.round((cache + plan.delta) * 100) / 100;
    return plan;
  };
  return { rows, append, cache: () => cache };
}

describe("trader dues ledger invariants", () => {
  it("idempotent accrual: the same key twice books once and moves the balance once", () => {
    const l = makeLedger();
    const accrue = () => l.append([{ entryType: "ACCRUED", amount: 75, idempotencyKey: ledgerKeys.accrued("rec-1") }]);
    expect(accrue().entries).toHaveLength(1);
    const replay = accrue();
    expect(replay.entries).toHaveLength(0);
    expect(replay.skipped).toEqual(["ACCRUED:rec-1"]);
    expect(replay.delta).toBe(0);
    expect(l.rows).toHaveLength(1);
    expect(l.cache()).toBe(75);
  });

  it("a duplicate key inside one batch is written once", () => {
    const plan = planLedgerAppend(0, [
      { amount: 10, idempotencyKey: "K" },
      { amount: 10, idempotencyKey: "K" },
    ]);
    expect(plan.entries).toHaveLength(1);
    expect(plan.delta).toBe(10);
  });

  it("refuses an entry without a key", () => {
    expect(() => planLedgerAppend(0, [{ amount: 1, idempotencyKey: "" }])).toThrow(/idempotency key/);
  });

  it("Σ amount = chain tip = cached balance after any sequence of movements", () => {
    const l = makeLedger();
    l.append([
      { entryType: "DEPOSIT_PAYABLE", amount: -1000, idempotencyKey: ledgerKeys.heldPayable("r1") },
      { entryType: "ACCRUED", amount: 150.55, idempotencyKey: ledgerKeys.accrued("r1") },
    ]);
    l.append([{ entryType: "ACCRUED", amount: 99.1, idempotencyKey: ledgerKeys.accrued("r2") }]);
    l.append([{ entryType: "REVERSED", amount: -20.05, idempotencyKey: ledgerKeys.reversed("r2", "ret-1") }]);
    l.append([{ entryType: "WAIVED", amount: -79.05, idempotencyKey: ledgerKeys.waived("r2") }]);
    l.append([{ entryType: "DEPOSIT_PAYABLE_REVERSED", amount: 200, idempotencyKey: ledgerKeys.heldPayableReversed("r1", "ret-2") }]);
    l.append([{ entryType: "PAYOUT", amount: 649.45, idempotencyKey: ledgerKeys.supplierPayout("t1", "TRX-9") }]);

    const sum = Math.round(l.rows.reduce((a, r) => a + r.amount * 100, 0)) / 100;
    expect(sum).toBe(0);
    expect(l.rows[l.rows.length - 1].balanceAfter).toBe(0);
    const rec = reconcileLedger(l.rows, l.cache());
    expect(rec.consistent).toBe(true);
    expect(rec.ledgerBalance).toBe(0);
    expect(rec.cacheDrift).toBe(0);
    expect(rec.signMismatches).toEqual([]);
  });

  it("a payment cannot double-apply: the second PAID for the same invoice is a no-op", () => {
    const l = makeLedger();
    l.append([{ entryType: "ACCRUED", amount: 1000, idempotencyKey: ledgerKeys.accrued("r1") }]);
    const pay = () => l.append([{ entryType: "PAID", amount: -1000, idempotencyKey: ledgerKeys.invoicePaid("inv-1") }]);
    pay();
    pay();
    expect(l.rows.filter((r) => r.entryType === "PAID")).toHaveLength(1);
    expect(l.cache()).toBe(0);
    expect(reconcileLedger(l.rows, l.cache()).consistent).toBe(true);
  });

  it("reconciliation catches a drifted cache, a broken chain and duplicate keys", () => {
    const rows = [
      { id: "a", entryType: "ACCRUED", amount: 100, balanceBefore: 0, balanceAfter: 100, idempotencyKey: "ACCRUED:1" },
      { id: "b", entryType: "ACCRUED", amount: 50, balanceBefore: 100, balanceAfter: 160, idempotencyKey: "ACCRUED:2" },
      { id: "c", entryType: "PAID", amount: 30, balanceBefore: 160, balanceAfter: 190, idempotencyKey: "ACCRUED:2" },
    ];
    const rec = reconcileLedger(rows, 500);
    expect(rec.consistent).toBe(false);
    expect(rec.ledgerBalance).toBe(180);
    expect(rec.chainTip).toBe(190);
    expect(rec.cacheDrift).toBe(320);
    expect(rec.chainBreaks.map((b) => b.entryId)).toEqual(["b"]);
    expect(rec.duplicateKeys).toEqual(["ACCRUED:2"]);
    expect(rec.signMismatches.map((m) => m.entryId)).toEqual(["c"]);
  });

  it("an empty ledger with a zero cache is consistent; a non-zero cache is drift", () => {
    expect(reconcileLedger([], 0).consistent).toBe(true);
    const rec = reconcileLedger([], "12.5");
    expect(rec.consistent).toBe(false);
    expect(rec.cacheDrift).toBe(12.5);
  });

  it("tolerates Decimal-like strings with 4 decimals within one piastre", () => {
    const rows = [{ id: "a", entryType: "ACCRUED", amount: "100.0000", balanceBefore: "0.0000", balanceAfter: "100.0000", idempotencyKey: "k" }];
    expect(reconcileLedger(rows, "100.0040").consistent).toBe(true);
  });

  it("keys: one per business event, long payout references hashed under the column width", () => {
    expect(ledgerKeys.accrued("r")).toBe("ACCRUED:r");
    expect(ledgerKeys.invoicePaid("i")).toBe("PAID:invoice:i");
    expect(ledgerKeys.reversed("r", "ret")).not.toBe(ledgerKeys.reversed("r", "ret2"));
    const long = ledgerKeys.supplierPayout("t".repeat(36), "R".repeat(400));
    expect(long.length).toBeLessThanOrEqual(LEDGER_KEY_MAX);
    expect(long.startsWith("PAYOUT:refsha:")).toBe(true);
    expect(ledgerKeys.supplierPayout("t", "TRX-1")).toBe("PAYOUT:ref:t:TRX-1");
  });
});
