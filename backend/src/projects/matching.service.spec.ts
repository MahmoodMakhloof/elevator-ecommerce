import { MatchingService } from "./matching.service";

describe("MatchingService.matchItemsToBomItem", () => {
  const prisma: any = {
    billOfMaterialItem: { findUnique: jest.fn() },
    item: { findMany: jest.fn() },
  };
  const service = new MatchingService(prisma);

  it("returns candidates in stored order, scored by rank", async () => {
    prisma.billOfMaterialItem.findUnique.mockResolvedValue({
      id: "l1", quantity: 1, itemId: "b", candidateItemIds: ["b", "a"], customerPinned: false,
    });
    prisma.item.findMany.mockResolvedValue([{ id: "a", supplierListings: [{}] }, { id: "b", supplierListings: [{}] }]);
    const out = await service.matchItemsToBomItem("l1");
    expect(out.map((c) => c.item.id)).toEqual(["b", "a"]);
    expect(out[0].score).toBeGreaterThan(out[1].score);
    expect(prisma.item.findMany.mock.calls[0][0].where.id).toEqual({ in: ["b", "a"] });
  });

  it("returns [] for a line with no candidates", async () => {
    prisma.billOfMaterialItem.findUnique.mockResolvedValue({ id: "l2", quantity: 1, itemId: null, candidateItemIds: null, customerPinned: false });
    expect(await service.matchItemsToBomItem("l2")).toEqual([]);
  });
});
