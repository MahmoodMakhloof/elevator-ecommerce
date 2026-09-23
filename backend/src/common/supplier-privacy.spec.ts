import { Prisma } from "@prisma/client";
import { stripSupplierIdentity, stripInternalCostFields } from "./supplier-privacy";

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

  it("removes reservedSupplierId — it identifies a supplier, not a cost", () => {
    const payload = { id: "oi-1", reservedSupplierId: "trader-1", quantity: 2 };
    expect(stripSupplierIdentity(payload)).toEqual({ id: "oi-1", quantity: 2 });
  });
});

describe("stripInternalCostFields", () => {
  it("removes internal price/margin/commission fields", () => {
    const payload = {
      id: "oi-1",
      price: 100,
      internalPrice: 70,
      internalSupplierPrice: 70,
      adminMargin: 30,
      commissionRate: 0.1,
      commissionAmount: 7,
      commissionAccrued: true,
      manufacturerPrice: 500,
      platformMarkup: 50,
    };
    expect(stripInternalCostFields(payload)).toEqual({ id: "oi-1", price: 100 });
  });

  it("does not remove reservedSupplierId — that is identity, not cost", () => {
    const payload = { id: "oi-1", reservedSupplierId: "trader-1" };
    expect(stripInternalCostFields(payload)).toEqual(payload);
  });

  it("recurses into arrays and nested objects", () => {
    const payload = {
      orderItems: [{ id: "oi-1", adminMargin: 30 }, { id: "oi-2", internalPrice: 10 }],
    };
    expect(stripInternalCostFields(payload)).toEqual({
      orderItems: [{ id: "oi-1" }, { id: "oi-2" }],
    });
  });

  it("leaves Date and Decimal values untouched", () => {
    const when = new Date("2026-09-20T00:00:00Z");
    const amount = new Prisma.Decimal("19.9900");
    const out = stripInternalCostFields({
      createdAt: when,
      totalCost: amount,
      adminMargin: 5,
    });
    expect(out.createdAt).toBeInstanceOf(Date);
    expect(out.createdAt.getTime()).toBe(when.getTime());
    expect(out.totalCost).toBeInstanceOf(Prisma.Decimal);
    expect((out.totalCost as Prisma.Decimal).toString()).toBe("19.99");
    expect((out as any).adminMargin).toBeUndefined();
  });

  it("returns null and undefined unchanged", () => {
    expect(stripInternalCostFields(null as any)).toBeNull();
    expect(stripInternalCostFields(undefined as any)).toBeUndefined();
  });
});
