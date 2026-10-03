import { BomResolverService } from "./bom-resolver.service";

const make = () => {
  const prisma: any = { item: { findMany: jest.fn() }, supplierListing: { findMany: jest.fn() } };
  return { prisma, svc: new BomResolverService(prisma) };
};

describe("BomResolverService", () => {
  it("drops inactive/deleted candidates, even as the UNAVAILABLE fallback", async () => {
    const { prisma, svc } = make();
    prisma.item.findMany.mockResolvedValue([{ id: "b" }]); // "a" inactive/deleted
    prisma.supplierListing.findMany.mockResolvedValue([]);
    const out = await svc.resolveLines([
      { id: "l1", quantity: 1, itemId: "a", candidateItemIds: ["a", "b"], customerPinned: false },
      { id: "l2", quantity: 1, itemId: "a", candidateItemIds: null, customerPinned: false },
    ]);
    expect(out.get("l1")).toEqual({ itemId: "b", status: "UNAVAILABLE", candidates: ["b"] });
    expect(out.get("l2")).toEqual({ itemId: null, status: "UNAVAILABLE", candidates: [] });
    expect(prisma.item.findMany).toHaveBeenCalledWith({
      where: { id: { in: ["a", "b"] }, isActive: true }, select: { id: true },
    });
  });

  it("loadCatalog maps parentId null and min price / null", async () => {
    const { prisma, svc } = make();
    prisma.item.findMany.mockResolvedValue([
      { id: "x", name: "X", categoryId: "c", brandId: null, specifications: null, category: { parentId: null },
        supplierListings: [{ supplierPrice: "120" }, { supplierPrice: 90 }] },
      { id: "y", name: "Y", categoryId: "c", brandId: "br", specifications: { k: 1 }, category: { parentId: "p" },
        supplierListings: [] },
    ]);
    const cat = await svc.loadCatalog();
    expect(cat[0]).toMatchObject({ categoryParentId: null, minSupplierPrice: 90, brandId: null });
    expect(cat[1]).toMatchObject({ categoryParentId: "p", minSupplierPrice: null, brandId: "br" });
  });
});
