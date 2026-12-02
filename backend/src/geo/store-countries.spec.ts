import { BadRequestException } from "@nestjs/common";
import { assertStoreShipsTo, checkStoreCountry, STORE_NOT_AVAILABLE } from "./store-countries";

describe("store countries", () => {
  it("decides from the governorate's country", () => {
    expect(checkStoreCountry("EG", undefined, { code: "EG", storeEnabled: true })).toEqual({ ok: true, countryCode: "EG" });
    expect(checkStoreCountry("eg", "EG", { code: "EG", storeEnabled: true })).toEqual({ ok: true, countryCode: "EG" });
    expect(checkStoreCountry("SA", undefined, { code: "SA", storeEnabled: false })).toEqual({
      ok: false,
      reason: "store-closed",
      countryCode: "SA",
    });
    expect(checkStoreCountry("SA", undefined, null)).toMatchObject({ ok: false, reason: "store-closed" });
    expect(checkStoreCountry(null, undefined, null)).toMatchObject({ ok: false, reason: "unknown-country" });
    expect(checkStoreCountry("EG", "SA", { code: "EG", storeEnabled: true })).toMatchObject({
      ok: false,
      reason: "country-mismatch",
    });
  });

  const prisma = (sectionCountry: string | null, storeEnabled: boolean) => ({
    section: { findUnique: jest.fn().mockResolvedValue(sectionCountry ? { country: { code: sectionCountry } } : null) },
    country: { findUnique: jest.fn().mockResolvedValue(sectionCountry ? { code: sectionCountry, storeEnabled } : null) },
  });

  it("lets an Egyptian address through", async () => {
    await expect(assertStoreShipsTo(prisma("EG", true), "sec-1")).resolves.toBe("EG");
  });

  it("refuses checkout outside store countries with a clear code", async () => {
    const p = assertStoreShipsTo(prisma("SA", false), "sec-riyadh");
    await expect(p).rejects.toBeInstanceOf(BadRequestException);
    await expect(assertStoreShipsTo(prisma("SA", false), "sec-riyadh")).rejects.toMatchObject({
      response: expect.objectContaining({ code: STORE_NOT_AVAILABLE, countryCode: "SA" }),
    });
  });

  it("refuses an address whose country contradicts its governorate", async () => {
    await expect(assertStoreShipsTo(prisma("EG", true), "sec-1", "SA")).rejects.toMatchObject({
      response: expect.objectContaining({ reason: "country-mismatch" }),
    });
  });
});
