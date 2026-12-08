import { describe, expect, it } from "vitest";
import { homeRole, syncedHint } from "./role";

describe("homeRole (v11: declaredRole decides)", () => {
  it("an owner is never shown the technician home, whatever the device remembers (see syncedHint)", () => {
    expect(homeRole({ proType: null, declaredRole: "OWNER" })).toBe("customer");
    expect(homeRole({ proType: null, declaredRole: null })).toBe("customer");
  });

  it("technician and company follow the declared role", () => {
    expect(homeRole({ proType: null, declaredRole: "TECHNICIAN" })).toBe("tech");
    expect(homeRole({ proType: null, declaredRole: "COMPANY" })).toBe("company");
  });

  it("a verified pro type does not override an explicit OWNER", () => {
    expect(homeRole({ proType: "TECHNICIAN", declaredRole: "OWNER" })).toBe("customer");
  });

  it("older API (no declaredRole field): verified type, else customer; never the device hint", () => {
    expect(homeRole({ proType: "COMPANY" })).toBe("company");
    expect(homeRole({ proType: null })).toBe("customer");
    expect(homeRole({})).toBe("customer");
  });
});

describe("syncedHint (server wins)", () => {
  it("replaces a conflicting device hint", () => {
    expect(syncedHint({ declaredRole: "OWNER" }, "TECHNICIAN")).toBe("OWNER");
    expect(syncedHint({ declaredRole: null }, "COMPANY")).toBe("OWNER");
  });
  it("leaves it alone when they agree or the server has not answered", () => {
    expect(syncedHint({ declaredRole: "TECHNICIAN" }, "TECHNICIAN")).toBeNull();
    expect(syncedHint({ proType: null }, "TECHNICIAN")).toBeNull();
    expect(syncedHint(null, "TECHNICIAN")).toBeNull();
  });
});
