import { evaluateSafeExpression } from "./safe-expression";

describe("evaluateSafeExpression", () => {
  const ctx = {
    elevatorsCount: 4,
    stops: 6,
    capacityKg: 1000,
    doorType: "AUTOMATIC",
    project: { buildingsCount: 2, floorsPerBuilding: 6 },
    spec: { stops: 6, speedMps: 1.6 },
    ceil: Math.ceil,
    floor: Math.floor,
    round: Math.round,
    min: Math.min,
    max: Math.max,
  };

  describe("formula shapes used by BOM patterns", () => {
    it("evaluates arithmetic over context variables", () => {
      expect(evaluateSafeExpression("elevatorsCount * stops", ctx)).toBe(24);
      expect(evaluateSafeExpression("stops * 2 + 1", ctx)).toBe(13);
      expect(evaluateSafeExpression("capacityKg / 100 - 2", ctx)).toBe(8);
      expect(evaluateSafeExpression("stops % 4", ctx)).toBe(2);
    });

    it("supports the whitelisted math helpers, including multi-arg min/max", () => {
      expect(evaluateSafeExpression("ceil(stops / 4)", ctx)).toBe(2);
      expect(evaluateSafeExpression("floor(spec.speedMps)", ctx)).toBe(1);
      expect(evaluateSafeExpression("round(capacityKg / 300)", ctx)).toBe(3);
      expect(evaluateSafeExpression("max(2, elevatorsCount, 3)", ctx)).toBe(4);
      expect(evaluateSafeExpression("min(stops, elevatorsCount)", ctx)).toBe(4);
    });

    it("supports comparisons, ternaries, and logical operators", () => {
      expect(
        evaluateSafeExpression("capacityKg > 800 ? 2 : 1", ctx)
      ).toBe(2);
      expect(
        evaluateSafeExpression("doorType === 'AUTOMATIC' ? stops : 0", ctx)
      ).toBe(6);
      expect(
        evaluateSafeExpression("stops >= 6 && elevatorsCount >= 4", ctx)
      ).toBe(true);
      expect(evaluateSafeExpression("stops < 3 || capacityKg >= 1000", ctx)).toBe(
        true
      );
      expect(evaluateSafeExpression("!(stops < 3)", ctx)).toBe(true);
    });

    it("supports dotted access into the context objects", () => {
      expect(evaluateSafeExpression("project.buildingsCount * spec.stops", ctx)).toBe(
        12
      );
      expect(evaluateSafeExpression("spec.missing", ctx)).toBeUndefined();
    });

    it("supports string results for attribute formulas", () => {
      expect(evaluateSafeExpression("doorType", ctx)).toBe("AUTOMATIC");
      expect(
        evaluateSafeExpression("capacityKg >= 1000 ? 'HEAVY' : 'LIGHT'", ctx)
      ).toBe("HEAVY");
    });

    it("handles unary minus and parentheses", () => {
      expect(evaluateSafeExpression("-(stops - 10)", ctx)).toBe(4);
      expect(evaluateSafeExpression("(stops + 2) * (elevatorsCount - 1)", ctx)).toBe(
        24
      );
    });
  });

  describe("containment — what made new Function unsafe", () => {
    it("throws on unknown identifiers (no global access)", () => {
      expect(() => evaluateSafeExpression("process.exit(1)", ctx)).toThrow(
        /Unknown identifier/
      );
      expect(() => evaluateSafeExpression("globalThis", ctx)).toThrow(
        /Unknown identifier/
      );
      expect(() => evaluateSafeExpression("require('fs')", ctx)).toThrow(
        /Unknown identifier/
      );
    });

    it("refuses constructor/prototype escape chains", () => {
      expect(() =>
        evaluateSafeExpression("spec.constructor", ctx)
      ).toThrow(/not allowed/);
      expect(() =>
        evaluateSafeExpression("project.__proto__", ctx)
      ).toThrow(/not allowed/);
      expect(() => evaluateSafeExpression("constructor", ctx)).toThrow(
        /not allowed/
      );
    });

    it("refuses property reads on primitives (no 'x'.constructor)", () => {
      expect(() => evaluateSafeExpression("doorType.constructor", ctx)).toThrow(
        /not allowed/
      );
      expect(() => evaluateSafeExpression("capacityKg.toFixed", ctx)).toThrow(
        /not allowed/
      );
    });

    it("only calls functions provided by the context", () => {
      expect(() => evaluateSafeExpression("doorType()", ctx)).toThrow(
        /not a callable/
      );
      // Method-style calls are not even parseable as calls.
      expect(() => evaluateSafeExpression("spec.stops()", ctx)).toThrow();
    });

    it("rejects malformed input", () => {
      expect(() => evaluateSafeExpression("stops +", ctx)).toThrow();
      expect(() => evaluateSafeExpression("(stops", ctx)).toThrow();
      expect(() => evaluateSafeExpression("stops; 1", ctx)).toThrow();
      expect(() => evaluateSafeExpression("`${stops}`", ctx)).toThrow();
      expect(() => evaluateSafeExpression("a".repeat(3000), ctx)).toThrow(
        /too long/
      );
    });
  });
});
