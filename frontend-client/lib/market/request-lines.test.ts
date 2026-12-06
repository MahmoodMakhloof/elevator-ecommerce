import { describe, expect, it } from "vitest";
import { buildRequestLines, validTitle } from "./request-lines";

const line = (name: string, extra: Partial<{ unit: string; partNumber: string; notes: string; quantity: number }> = {}) => ({
  kind: "PART" as const,
  name,
  quantity: extra.quantity ?? 1,
  unit: extra.unit ?? "",
  partNumber: extra.partNumber ?? "",
  notes: extra.notes ?? "",
});
const base = { title: "", brand: "", categoryId: "", quantity: 1, lines: [] as ReturnType<typeof line>[] };

describe("validTitle", () => {
  it("drops names shorter than 2 characters", () => {
    expect(validTitle("")).toBeUndefined();
    expect(validTitle(" a ")).toBeUndefined();
    expect(validTitle(" ab ")).toBe("ab");
  });
});

describe("buildRequestLines", () => {
  it("is undefined without extra items", () => {
    expect(buildRequestLines({ ...base, title: "Motor", lines: [line("  ")] })).toBeUndefined();
  });
  it("puts the main item first when it has a name", () => {
    const r = buildRequestLines({ ...base, title: " Motor ", brand: "Fuji", quantity: 2, lines: [line("Rope", { unit: "m" })] })!;
    expect(r).toEqual([
      { kind: "PART", name: "Motor", quantity: 2, brand: "Fuji" },
      { kind: "PART", name: "Rope", quantity: 1, unit: "m" },
    ]);
  });
  it("never sends the first extra item twice when the name is missing or too short", () => {
    const r = buildRequestLines({ ...base, title: "x", categoryId: "c1", lines: [line("Rope"), line("Door")] })!;
    expect(r).toHaveLength(2);
    expect(r.map((l) => l.name)).toEqual(["Rope", "Door"]);
    expect(r[0].categoryId).toBe("c1");
  });
});
