import { describe, expect, it } from "vitest";
import { NEED_ROUTES, nextNeedStep } from "./route-need";

describe("nextNeedStep", () => {
  it("asks the first question when nothing is answered", () => {
    expect(nextNeedStep(null, null)).toEqual({ type: "ask", step: "KIND" });
  });

  it("routes parts straight to the open market (no second question)", () => {
    expect(nextNeedStep("PARTS", null)).toEqual({ type: "route", destination: "PARTS" });
    expect(nextNeedStep("PARTS", "PROJECT")).toEqual({ type: "route", destination: "PARTS" });
  });

  it("asks the scope question for work", () => {
    expect(nextNeedStep("WORK", null)).toEqual({ type: "ask", step: "SCOPE" });
  });

  it("routes a single job to «اطلب فني» and a project to a tender", () => {
    expect(nextNeedStep("WORK", "SINGLE")).toEqual({ type: "route", destination: "TECHNICIAN" });
    expect(nextNeedStep("WORK", "PROJECT")).toEqual({ type: "route", destination: "TENDER" });
  });

  it("points every destination at an existing create flow", () => {
    expect(NEED_ROUTES).toEqual({ PARTS: "/market", TECHNICIAN: "/technicians/request", TENDER: "/tenders/new" });
  });
});
