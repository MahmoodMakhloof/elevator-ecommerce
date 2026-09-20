import { Prisma } from "@prisma/client";
import { stripSupplierIdentity } from "./supplier-privacy";

describe("stripSupplierIdentity", () => {
  it("removes a nested trader object entirely", () => {
    const payload = {
      id: "so-1",
      status: "SHIPPED",
      trader: { id: "t-1", companyName: "الهواري للكباين", city: "القاهرة" },
    };
    expect(stripSupplierIdentity(payload)).toEqual({ id: "so-1", status: "SHIPPED" });
  });

  it("removes supplier and manufacturer keys too", () => {
    const payload = {
      supplier: { companyName: "مورد" },
      manufacturer: { companyName: "مصنع" },
      total: 100,
    };
    expect(stripSupplierIdentity(payload)).toEqual({ total: 100 });
  });

  it("removes foreign keys that identify a supplier", () => {
    const payload = { id: "o-1", traderId: "t-1", supplierId: "t-2", manufacturerId: "t-3" };
    expect(stripSupplierIdentity(payload)).toEqual({ id: "o-1" });
  });

  it("recurses into arrays", () => {
    const payload = { subOrders: [{ id: "s1", trader: { companyName: "x" } }] };
    expect(stripSupplierIdentity(payload)).toEqual({ subOrders: [{ id: "s1" }] });
  });

  it("preserves trust signals that are not identity", () => {
    const payload = { rating: 4.5, isVerified: true, totalReviews: 12 };
    expect(stripSupplierIdentity(payload)).toEqual(payload);
  });

  it("leaves Date and Decimal values untouched", () => {
    const when = new Date("2026-09-20T00:00:00Z");
    const amount = new Prisma.Decimal("19.9900");
    const out = stripSupplierIdentity({ createdAt: when, totalCost: amount });
    expect(out.createdAt).toBeInstanceOf(Date);
    expect(out.createdAt.getTime()).toBe(when.getTime());
    expect(out.totalCost).toBeInstanceOf(Prisma.Decimal);
    expect((out.totalCost as Prisma.Decimal).toString()).toBe("19.99");
  });

  it("returns null and undefined unchanged", () => {
    expect(stripSupplierIdentity(null as any)).toBeNull();
    expect(stripSupplierIdentity(undefined as any)).toBeUndefined();
  });
});
