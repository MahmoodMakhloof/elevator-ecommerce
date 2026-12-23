import { describe, expect, it } from "vitest";
import { parseOfferPrefill } from "../services/offer-request";
import { NEED_GROUPS, NEED_ROUTES, needAnswers, needDestination, needGroups, needHref } from "./route-need";

describe("«ماذا تحتاج؟» on one page", () => {
  it("shows every choice, once", () => {
    const all = NEED_GROUPS.flatMap((g) => g.choices);
    expect(all).toEqual(["PARTS", "REPAIR", "MAINTENANCE", "INSTALLATION", "MODERNIZATION", "PROJECT", "CABIN"]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("sends parts to the open market, a project to a tender and a cabin to the studio", () => {
    expect(needHref("PARTS")).toBe("/market");
    expect(needHref("PROJECT")).toBe("/tenders/new");
    expect(needHref("CABIN")).toBe("/studio");
  });

  it("puts asking for a technician last for somebody in the trade", () => {
    expect(needGroups(false)).toBe(NEED_GROUPS);
    expect(needGroups(true).map((g) => g.key)).toEqual(["parts", "project", "work"]);
  });

  it("opens the technician request with the service the form knows", () => {
    for (const choice of ["REPAIR", "MAINTENANCE", "INSTALLATION", "MODERNIZATION"] as const) {
      const url = new URL(needHref(choice), "https://montralift.com");
      expect(url.pathname).toBe("/technicians/request");
      expect(parseOfferPrefill(url.searchParams).service).toBe(choice.toLowerCase());
    }
  });

  it("still answers both analytics questions with one tap", () => {
    expect(needAnswers("PARTS")).toEqual([{ step: "KIND", answer: "PARTS" }]);
    expect(needAnswers("MAINTENANCE")).toEqual([
      { step: "KIND", answer: "WORK" },
      { step: "SCOPE", answer: "SINGLE" },
    ]);
    expect(needAnswers("PROJECT")).toEqual([
      { step: "KIND", answer: "WORK" },
      { step: "SCOPE", answer: "PROJECT" },
    ]);
    expect(needAnswers("CABIN")).toEqual([{ step: "KIND", answer: "CABIN" }]);
  });

  it("points every destination at an existing create flow", () => {
    expect(NEED_ROUTES).toEqual({ PARTS: "/market", TECHNICIAN: "/technicians/request", TENDER: "/tenders/new", CABIN: "/studio" });
    expect(needDestination("MODERNIZATION")).toBe("TECHNICIAN");
  });
});
