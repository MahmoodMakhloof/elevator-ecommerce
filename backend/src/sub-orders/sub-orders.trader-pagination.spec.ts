import { SubOrdersService } from "./sub-orders.service";
import { SupplierListingsService } from "../supplier-listings/supplier-listings.service";
import { ReturnsService } from "../returns/returns.service";

/**
 * Trader lists are paginated only when asked (`page` given); without it they
 * keep returning the plain array the web trader portal reads.
 */
describe("trader list pagination", () => {
  const paging = { page: 2, limit: 10, skip: 10 };

  describe("SubOrdersService.getSubOrdersForTrader", () => {
    const make = () => {
      const service = Object.create(SubOrdersService.prototype) as any;
      service.prisma = { subOrder: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(42) } };
      return service;
    };

    it("returns the plain array without paging", async () => {
      const service = make();
      expect(await service.getSubOrdersForTrader("t1")).toEqual([]);
      const args = service.prisma.subOrder.findMany.mock.calls[0][0];
      expect(args.skip).toBeUndefined();
      expect(args.take).toBeUndefined();
      expect(service.prisma.subOrder.count).not.toHaveBeenCalled();
    });

    it("returns the page envelope with paging", async () => {
      const service = make();
      expect(await service.getSubOrdersForTrader("t1", undefined, paging)).toEqual({ items: [], total: 42, page: 2, limit: 10 });
      const args = service.prisma.subOrder.findMany.mock.calls[0][0];
      expect(args).toMatchObject({ skip: 10, take: 10 });
      // Count and list use the same filter.
      expect(service.prisma.subOrder.count).toHaveBeenCalledWith({ where: args.where });
    });
  });

  describe("SupplierListingsService", () => {
    const make = () => {
      const service = Object.create(SupplierListingsService.prototype) as any;
      service.prisma = {
        user: { findUnique: jest.fn().mockResolvedValue({ role: "TRADER", traderProfile: { id: "s1" } }) },
        supplierListing: { findMany: jest.fn().mockResolvedValue([{ id: "l1" }]), count: jest.fn().mockResolvedValue(11) },
        item: { findMany: jest.fn().mockResolvedValue([]) },
      };
      return service;
    };

    it("findAll keeps the array without paging", async () => {
      const service = make();
      expect(await service.findAll("u1")).toEqual([{ id: "l1" }]);
      expect(service.prisma.supplierListing.count).not.toHaveBeenCalled();
    });

    it("findAll pages when asked", async () => {
      const service = make();
      expect(await service.findAll("u1", paging)).toEqual({ items: [{ id: "l1" }], total: 11, page: 2, limit: 10 });
      expect(service.prisma.supplierListing.findMany.mock.calls[0][0]).toMatchObject({ where: { supplierId: "s1" }, skip: 10, take: 10 });
    });

    it("findAvailableItems is unchanged without search/limit", async () => {
      const service = make();
      await service.findAvailableItems("u1");
      const args = service.prisma.item.findMany.mock.calls[0][0];
      expect(args.take).toBeUndefined();
      expect(args.where.AND).toBeUndefined();
    });

    it("findAvailableItems searches every word and caps the result", async () => {
      const service = make();
      await service.findAvailableItems("u1", { search: "  door   motor ", limit: 50 });
      const args = service.prisma.item.findMany.mock.calls[0][0];
      expect(args.take).toBe(50);
      expect(args.where.AND).toEqual([
        { OR: [{ name: { contains: "door" } }, { nameAr: { contains: "door" } }, { brand: { contains: "door" } }] },
        { OR: [{ name: { contains: "motor" } }, { nameAr: { contains: "motor" } }, { brand: { contains: "motor" } }] },
      ]);
      // Never offers an item the supplier already lists.
      expect(args.where.supplierListings).toEqual({ none: { supplierId: "s1" } });
    });
  });

  describe("ReturnsService.getTraderReturns", () => {
    const make = () => {
      const service = Object.create(ReturnsService.prototype) as any;
      service.prisma = { returnRequest: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(3) } };
      service.logger = { error: jest.fn() };
      return service;
    };

    it("returns the plain array without paging", async () => {
      const service = make();
      expect(await service.getTraderReturns("t1", {})).toEqual([]);
      expect(service.prisma.returnRequest.count).not.toHaveBeenCalled();
      expect(service.prisma.returnRequest.findMany.mock.calls[0][0].take).toBeUndefined();
    });

    it("returns the page envelope with paging", async () => {
      const service = make();
      expect(await service.getTraderReturns("t1", { status: "PENDING" }, paging)).toEqual({ items: [], total: 3, page: 2, limit: 10 });
      expect(service.prisma.returnRequest.count).toHaveBeenCalledWith({ where: { traderId: "t1", status: "PENDING" } });
      expect(service.prisma.returnRequest.findMany.mock.calls[0][0]).toMatchObject({ skip: 10, take: 10 });
    });
  });
});
