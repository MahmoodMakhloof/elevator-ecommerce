import { describe, expect, it } from "vitest";
import { OPEN_PILOT, isHrefOpen, parsePilot, pilotRefusal, sectionOfHref } from "./pilot";

describe("pilot scope on the web", () => {
  it("maps links to sections", () => {
    expect(sectionOfHref("/tenders/new")).toBe("tenders");
    expect(sectionOfHref("/used?x=1")).toBe("used");
    expect(sectionOfHref("/projects-gallery")).toBe("projects");
    expect(sectionOfHref("/technicians/request")).toBe("technicians");
    expect(sectionOfHref("/need")).toBeNull();
    expect(sectionOfHref("https://x.com/used")).toBeNull();
  });

  it("is open by default and on junk", () => {
    expect(parsePilot(null)).toEqual(OPEN_PILOT);
    expect(parsePilot({ hiddenSections: "used" })).toEqual(OPEN_PILOT);
    expect(isHrefOpen(OPEN_PILOT, "/used")).toBe(true);
  });

  it("hides a section's links only", () => {
    const scope = parsePilot({ hiddenSections: ["used", "nope"] });
    expect(scope.hiddenSections).toEqual(["used"]);
    expect(isHrefOpen(scope, "/used/mine")).toBe(false);
    expect(isHrefOpen(scope, "/market")).toBe(true);
    expect(isHrefOpen(scope, "/about")).toBe(true);
  });

  it("recognises pilot refusals from the API", () => {
    expect(pilotRefusal({ response: { data: { code: "PILOT_OUT_OF_AREA", message: "m" } } })).toEqual({ code: "PILOT_OUT_OF_AREA", message: "m" });
    expect(pilotRefusal({ code: "PILOT_SECTION_CLOSED" })).toEqual({ code: "PILOT_SECTION_CLOSED", message: undefined });
    expect(pilotRefusal(new Error("x"))).toBeNull();
  });
});
