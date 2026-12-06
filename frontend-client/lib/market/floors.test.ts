import { describe, expect, it } from "vitest";
import { FLOOR, localDigits, marketFloor } from "./floors";

const offer = (contacted = false, rated = false) => ({
  contacted,
  myReview: rated ? { rating: 5, comment: null } : null,
});

describe("marketFloor", () => {
  it("waits on the offers floor while there are no offers or none contacted", () => {
    expect(marketFloor({ status: "OPEN", offers: [] })).toBe(FLOOR.offers);
    expect(marketFloor({ status: "OPEN", offers: [offer(), offer()] })).toBe(FLOOR.offers);
  });

  it("moves to the deal floor after a contact reveal, until the customer answers", () => {
    expect(marketFloor({ status: "OPEN", offers: [offer(true)] })).toBe(FLOOR.deal);
    expect(marketFloor({ status: "OPEN", offers: [offer(true)], deal: { outcome: "NOT_YET" } })).toBe(FLOOR.deal);
  });

  it("asks for a rating after a confirmed purchase, and is done once rated", () => {
    expect(marketFloor({ status: "CLOSED", offers: [offer(true)], deal: { outcome: "BOUGHT" } })).toBe(FLOOR.rating);
    expect(marketFloor({ status: "CLOSED", offers: [offer(true, true)], deal: { outcome: "BOUGHT" } })).toBe(FLOOR.done);
  });

  it("ends the journey when bought elsewhere or no longer needed", () => {
    expect(marketFloor({ status: "CLOSED", offers: [offer(true)], deal: { outcome: "BOUGHT_ELSEWHERE" } })).toBe(FLOOR.done);
    expect(marketFloor({ status: "CANCELLED", offers: [], deal: { outcome: "GAVE_UP" } })).toBe(FLOOR.done);
  });
});

describe("localDigits", () => {
  it("uses Arabic-Indic digits in Arabic only", () => {
    expect(localDigits(42, true)).toBe("٤٢");
    expect(localDigits(42, false)).toBe("42");
  });
});
