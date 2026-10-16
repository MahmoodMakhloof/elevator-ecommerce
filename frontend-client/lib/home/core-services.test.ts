import { describe, expect, it } from "vitest";
import { CORE_SERVICES } from "./core-services";

describe("CORE_SERVICES", () => {
  it("lists exactly the four core services with internal routes and both languages", () => {
    expect(CORE_SERVICES.map((s) => s.id)).toEqual(["parts", "installation", "maintenance", "cabin"]);
    for (const s of CORE_SERVICES) {
      expect(s.href.startsWith("/")).toBe(true);
      expect(s.title.ar.trim()).not.toBe("");
      expect(s.title.en.trim()).not.toBe("");
      expect(s.hint.ar.trim()).not.toBe("");
      expect(s.hint.en.trim()).not.toBe("");
    }
  });

  it("sends spare parts to the category picker first", () => {
    expect(CORE_SERVICES.find((s) => s.id === "parts")?.href).toBe("/categories");
  });
});
