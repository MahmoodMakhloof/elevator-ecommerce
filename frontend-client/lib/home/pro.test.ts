import { describe, expect, it } from "vitest";
import { isProvider, isVerifiedPro, proRole, verifyState } from "./pro";

const approved = "2026-12-01T00:00:00.000Z";

describe("the four states: guest, customer, technician, company", () => {
  it("a guest, a customer and a business account have no trade role", () => {
    expect(proRole(null)).toBeNull();
    expect(proRole({ role: "CUSTOMER", declaredRole: "OWNER" })).toBeNull();
    expect(proRole({ role: "CUSTOMER", declaredRole: null })).toBeNull();
    expect(proRole({ role: "TRADER", declaredRole: "COMPANY" })).toBeNull();
  });

  it("follows what the account says it is", () => {
    expect(proRole({ role: "CUSTOMER", declaredRole: "TECHNICIAN" })).toBe("TECHNICIAN");
    expect(proRole({ role: "CUSTOMER", declaredRole: "COMPANY", proType: "TECHNICIAN" })).toBe("COMPANY");
  });

  it("verified is for that role only", () => {
    expect(isVerifiedPro({ declaredRole: "TECHNICIAN", proType: "TECHNICIAN", proVerifiedAt: approved })).toBe(true);
    expect(isVerifiedPro({ declaredRole: "COMPANY", proType: "TECHNICIAN", proVerifiedAt: approved })).toBe(false);
    expect(isVerifiedPro({ declaredRole: "OWNER", proType: "TECHNICIAN", proVerifiedAt: approved })).toBe(false);
    expect(isVerifiedPro(null)).toBe(false);
  });

  it("a customer who also runs a provider profile works through Montra", () => {
    expect(isProvider({ declaredRole: "OWNER", serviceProviderId: "p1" })).toBe(true);
    expect(isProvider({ declaredRole: "TECHNICIAN", proType: null })).toBe(false);
  });

  it("reads the last application only while the role is not verified", () => {
    const tech = { declaredRole: "TECHNICIAN" as const };
    expect(verifyState(tech, null)).toBe("none");
    expect(verifyState(tech, { status: "PENDING" })).toBe("pending");
    expect(verifyState(tech, { status: "REJECTED" })).toBe("rejected");
    expect(verifyState({ ...tech, proType: "TECHNICIAN", proVerifiedAt: approved }, { status: "REJECTED" })).toBe("verified");
  });
});
