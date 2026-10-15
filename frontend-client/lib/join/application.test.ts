import { describe, expect, it } from "vitest";
import {
  EMPTY_APPLICATION,
  partnerApplicationSchema,
  serverMessage,
  toPartnerApplicationPayload,
} from "./application";

const valid = {
  ...EMPTY_APPLICATION,
  companyName: "شركة النور لقطع الغيار",
  contactName: "أحمد",
  phone: "+20 ١٠١ ٢٣٤ ٥٦٧٨",
  governorate: "القاهرة",
};

describe("partnerApplicationSchema", () => {
  it("accepts a minimal valid application with Arabic digits in the phone", () => {
    expect(partnerApplicationSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a non-mobile phone", () => {
    const r = partnerApplicationSchema.safeParse({ ...valid, phone: "0221234567" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe("phone");
  });

  it("allows an empty email but rejects a malformed one", () => {
    expect(partnerApplicationSchema.safeParse({ ...valid, email: "" }).success).toBe(true);
    expect(partnerApplicationSchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
  });

  it("enforces required lengths", () => {
    expect(partnerApplicationSchema.safeParse({ ...valid, companyName: "a" }).success).toBe(false);
    expect(partnerApplicationSchema.safeParse({ ...valid, governorate: "" }).success).toBe(false);
    expect(partnerApplicationSchema.safeParse({ ...valid, message: "x".repeat(1001) }).success).toBe(false);
  });
});

describe("toPartnerApplicationPayload", () => {
  it("normalises the phone, trims, and omits empty optionals", () => {
    const body = toPartnerApplicationPayload({ ...valid, kind: "CABIN_FACTORY", city: "  ", email: " a@b.co " });
    expect(body).toEqual({
      kind: "CABIN_FACTORY",
      companyName: "شركة النور لقطع الغيار",
      contactName: "أحمد",
      phone: "01012345678",
      email: "a@b.co",
      governorate: "القاهرة",
      city: undefined,
      commercialRecord: undefined,
      specialties: undefined,
      message: undefined,
      website: "",
    });
  });

  it("passes the honeypot through untouched", () => {
    expect(toPartnerApplicationPayload({ ...valid, website: "http://spam" }).website).toBe("http://spam");
  });
});

describe("serverMessage", () => {
  it("joins arrays and returns strings", () => {
    expect(serverMessage({ message: ["a", "b"] })).toBe("a · b");
    expect(serverMessage({ message: "bad phone" })).toBe("bad phone");
    expect(serverMessage({})).toBeNull();
    expect(serverMessage(null)).toBeNull();
  });
});
