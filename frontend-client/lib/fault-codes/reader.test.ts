import { describe, expect, it } from "vitest";
import { BARS, boardLabel, filterCodes, readShape, shapeDistance, toggleBar, type FaultShape } from "./reader";

const code = (code: string, segments: string | null, meaningAr = `معنى ${code}`, topic = "SAFETY"): FaultShape => ({ code, codeSlug: code, meaningAr, meaningEn: `meaning ${code}`, segments, topic });
const CODES = [
  code("03", "G", "الكالون مفتوح أثناء الحركة"),
  code("04", "A", "غياب فازة", "POWER"),
  code("15", "ACEG", "ارتفاع درجة حرارة الماكينة", "POWER"),
  code("16", "AG", "مشكلة في أمان الكالون"),
  code("22", "ABCEF", "المصعد في حالة الصيانة", "NOTICE"),
  { ...code("02", null, "الباب مفتوح"), displayNoteAr: "رقم الدور يظهر ويختفي" },
];
const codesOf = (list: FaultShape[]) => list.map((c) => c.code);

describe("reading a shape off the display", () => {
  it("presses bars on and off, always in order", () => {
    expect(toggleBar("", "G")).toBe("G");
    expect(toggleBar("G", "A")).toBe("AG");
    expect(toggleBar("AG", "G")).toBe("A");
    expect(shapeDistance("AG", "ACEG")).toBe(2);
  });

  it("gives the code with exactly these bars, and the ones it can still become, nearest first", () => {
    expect(readShape(CODES, "")).toEqual({ exact: null, more: [], near: [] });
    const a = readShape(CODES, "A");
    expect(a.exact?.code).toBe("04");
    expect(codesOf(a.more)).toEqual(["16", "15", "22"]);
    expect(readShape(CODES, "GA").exact?.code).toBe("16");
    expect(codesOf(readShape(CODES, "C").more)).toEqual(["15", "22"]);
  });

  it("offers the closest shapes when no code has these bars, for a bar that is burnt out", () => {
    const r = readShape(CODES, "DG");
    expect([r.exact, r.more]).toEqual([null, []]);
    expect(codesOf(r.near)).toEqual(["03"]);
  });

  it("finds a code by number, by words, and inside a group", () => {
    expect(codesOf(filterCodes(CODES, { q: "4" }))).toEqual(["04"]);
    expect(codesOf(filterCodes(CODES, { q: "١٦" }))).toEqual(["16"]);
    expect(codesOf(filterCodes(CODES, { q: "1" }))).toEqual(["15", "16"]);
    expect(codesOf(filterCodes(CODES, { q: "الكالون" }))).toEqual(["03", "16"]);
    expect(codesOf(filterCodes(CODES, { q: "امان" }))).toEqual(["03", "16", "02"]);
    expect(codesOf(filterCodes(CODES, { q: "رقم الدور" }))).toEqual(["02"]);
    expect(codesOf(filterCodes(CODES, { q: "ماكينه", topic: "POWER" }))).toEqual(["04", "15"]);
    expect(filterCodes(CODES, { q: "zzz" })).toEqual([]);
  });

  it("every bar has a touch area of at least 44 px at the size the screens use (240 px tall)", () => {
    const px = 240 / (176 + 28);
    expect(BARS).toHaveLength(7);
    for (const b of BARS) expect(Math.min(b.touch[2], b.touch[3]) * px).toBeGreaterThanOrEqual(44);
  });

  it("names the card as people say it", () => {
    const b = { brand: { name: "KAS", nameAr: "كاس" }, model: { name: "control card", nameAr: "كارت كاس", version: null } };
    expect(boardLabel(b, "ar")).toBe("كارت كاس KAS");
    expect(boardLabel(b, "en")).toBe("KAS control card");
    expect(boardLabel({ ...b, model: { name: "X1", version: "v2" } }, "ar")).toBe("كاس X1 v2");
  });
});
