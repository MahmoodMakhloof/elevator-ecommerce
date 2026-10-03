import { evaluateSafeExpression } from "../../common/safe-expression";
import { BOM_DEFAULTS, buildFormulaContext, originAr, requiredHpFor } from "./bom-context";

const project = { buildingsCount: 1, floorsPerBuilding: 6, elevatorsCount: 1 };
const spec = {
  capacityKg: 630, speedMps: 1, stops: 6, doorType: "AUTOMATIC",
  doorOriginPreference: "ITALY", machineType: "GEARED", machineOriginPreference: "TURKEY",
  controlType: "MICROPROCESSOR", cabinType: null,
  doorWidthCm: null, floorHeightM: null, pitDepthM: null, overheadM: null,
};

describe("bom-context", () => {
  it("requiredHpFor follows the load table", () => {
    expect(requiredHpFor(320)).toBe(6);
    expect(requiredHpFor(450)).toBe(7.5);
    expect(requiredHpFor(630)).toBe(10);
    expect(requiredHpFor(800)).toBe(12);
    expect(requiredHpFor(1000)).toBe(15);
    expect(requiredHpFor(1275)).toBe(20);
  });

  it("originAr maps enum to the Arabic adjective used in specs", () => {
    expect(originAr("ITALY")).toBe("إيطالي");
    expect(originAr("TURKEY")).toBe("تركي");
    expect(originAr("EUROPE")).toBeNull();
    expect(originAr(null)).toBeNull();
  });

  it("applies defaults and derives travel/shaft", () => {
    const ctx = buildFormulaContext(project, spec as any);
    expect(ctx.doorWidthCm).toBe(BOM_DEFAULTS.doorWidthCm);
    expect(ctx.travelM).toBe(15); // (6-1)*3
    expect(ctx.shaftM).toBeCloseTo(20.4); // 15 + 1.4 + 4
    expect(ctx.requiredHp).toBe(10);
    expect(ctx.requiredKw).toBe(7.5);
  });

  it("uses provided dimensions over defaults", () => {
    const ctx = buildFormulaContext(project, { ...spec, floorHeightM: 3.5, doorWidthCm: 90 } as any);
    expect(ctx.travelM).toBe(17.5);
    expect(ctx.doorWidthCm).toBe(90);
  });

  it("exposes originAr as a callable for safe expressions", () => {
    const ctx = buildFormulaContext(project, spec as any);
    expect(evaluateSafeExpression("originAr(machineOriginPreference)", ctx)).toBe("تركي");
    expect(evaluateSafeExpression("ceil(shaftM / 5) * 2", ctx)).toBe(10);
  });
});
