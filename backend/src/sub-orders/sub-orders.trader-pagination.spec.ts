import { BadRequestException } from "@nestjs/common";
import { SubOrdersService } from "./sub-orders.service";
import { SupplierListingsService } from "../supplier-listings/supplier-listings.service";
import { ReturnsService } from "../returns/returns.service";
import {
  parseBooleanFlag,
  parseSearchWords,
  parseStatusList,
  statusCounts,
  totalFromCounts,
} from "../common/pagination.util";

/**
 * Trader lists are paginated only when asked (`page` given); without it they
 * keep returning the plain array the web trader portal reads.
 */
describe("trader list pagination", () => {
  const paging = { page: 2, limit: 10, skip: 10 };

  describe("SubOrdersService.getSubOrdersForTrader", () => {
    const make = () => {
      const service = Object.create(SubOrdersService.prototype) as any;
      service.prisma = {
        subOrder: {
          findMany: jest.fn().mockResolvedValue([]),
          count: jest.fn().mockResolvedValue(42),
          groupBy: jest.fn().mockResolvedValue([
            { status: "ASSIGNED", _count: { _all: 30 } },
            { status: "SHIPPED", _count: { _all: 10 } },
            { status: "RE_SCHEDULED", _count: { _all: 2 } },
          ]),
        },
      };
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

    it("returns the page envelope with per-status counts", async () => {
      const service = make();
      const res = await service.getSubOrdersForTrader("t1", undefined, paging);
      expect(res).toMatchObject({ items: [], total: 42, page: 2, limit: 10 });
      expect(res.counts).toMatchObject({ all: 42, ASSIGNED: 30, SHIPPED: 10, RE_SCHEDULED: 2, DELIVERED: 0, CANCELLED: 0 });
      // Not-yet-assigned statuses are never counted.
      expect(res.counts.PENDING).toBeUndefined();
      const args = service.prisma.subOrder.findMany.mock.calls[0][0];
      expect(args).toMatchObject({ skip: 10, take: 10 });
      // The total is read off the counts: no extra COUNT query.
      expect(service.prisma.subOrder.count).not.toHaveBeenCalled();
      expect(service.prisma.subOrder.groupBy.mock.calls[0][0]).toMatchObject({ by: ["status"], where: args.where });
    });

    it("filters by a status list but counts every tab", async () => {
      const service = make();
      const res = await service.getSubOrdersForTrader("t1", ["ASSIGNED", "ACCEPTED", "RE_SCHEDULED"], paging);
      expect(res.total).toBe(32);
      expect(res.counts.all).toBe(42);
      const args = service.prisma.subOrder.findMany.mock.calls[0][0];
      expect(args.where.status).toEqual({ in: ["ASSIGNED", "ACCEPTED", "RE_SCHEDULED"] });
      const countWhere = service.prisma.subOrder.groupBy.mock.calls[0][0].where;
      expect(countWhere.status.in).toContain("DELIVERED");
    });

    it("keeps a single status as an equality filter (unchanged array answer)", async () => {
      const service = make();
      await service.getSubOrdersForTrader("t1", "SHIPPED");
      expect(service.prisma.subOrder.findMany.mock.calls[0][0].where).toEqual({ traderId: "t1", status: "SHIPPED" });
      expect(service.prisma.subOrder.groupBy).not.toHaveBeenCalled();
    });

    it("counts separately when the filter is outside the trader's tabs", async () => {
      const service = make();
      const res = await service.getSubOrdersForTrader("t1", "PENDING", paging);
      expect(res.total).toBe(42);
      expect(service.prisma.subOrder.count).toHaveBeenCalledWith({ where: service.prisma.subOrder.findMany.mock.calls[0][0].where });
    });

    it("rejects an unknown status", async () => {
      await expect(make().getSubOrdersForTrader("t1", "NOPE" as any, paging)).rejects.toBeInstanceOf(BadRequestException);
    });

    it("searches every word in order number, customer and item names, in list and counts alike", async () => {
      const service = make();
      await service.getSubOrdersForTrader("t1", ["SHIPPED"], paging, { search: ["ORD-12", "motor"] });
      const where = service.prisma.subOrder.findMany.mock.calls[0][0].where;
      expect(where.AND).toHaveLength(2);
      expect(where.AND[0].OR).toEqual(
        expect.arrayContaining([
          { order: { orderNumber: { contains: "ORD-12" } } },
          { order: { user: { name: { contains: "ORD-12" } } } },
          { order: { user: { phone: { contains: "ORD-12" } } } },
        ]),
      );
      expect(service.prisma.subOrder.groupBy.mock.calls[0][0].where.AND).toEqual(where.AND);
    });
  });

  describe("SupplierListingsService", () => {
    const make = () => {
      const service = Object.create(SupplierListingsService.prototype) as any;
      service.prisma = {
        user: { findUnique: jest.fn().mockResolvedValue({ role: "TRADER", traderProfile: { id: "s1" } }) },
        supplierListing: {
          findMany: jest.fn().mockResolvedValue([{ id: "l1" }]),
          count: jest.fn().mockResolvedValue(4),
          groupBy: jest.fn().mockResolvedValue([
            { status: "ACTIVE", _count: { _all: 9 } },
            { status: "INACTIVE", _count: { _all: 2 } },
          ]),
        },
        item: { findMany: jest.fn().mockResolvedValue([]) },
      };
      return service;
    };

    it("findAll keeps the array without paging", async () => {
      const service = make();
      expect(await service.findAll("u1")).toEqual([{ id: "l1" }]);
      expect(service.prisma.supplierListing.count).not.toHaveBeenCalled();
    });

    it("findAll pages when asked, with counts per status, all and lowStock", async () => {
      const service = make();
      expect(await service.findAll("u1", paging)).toEqual({
        items: [{ id: "l1" }],
        total: 11,
        page: 2,
        limit: 10,
        counts: { all: 11, ACTIVE: 9, INACTIVE: 2, PENDING_REVIEW: 0, lowStock: 4 },
      });
      expect(service.prisma.supplierListing.findMany.mock.calls[0][0]).toMatchObject({ where: { supplierId: "s1" }, skip: 10, take: 10 });
      expect(service.prisma.supplierListing.count).toHaveBeenCalledWith({ where: { supplierId: "s1", stock: { lte: 5 } } });
    });

    it("findAll filters status / lowStock / search; counts ignore the filters but not the search", async () => {
      const service = make();
      const res = await service.findAll("u1", paging, { status: ["INACTIVE"], search: ["door"] });
      expect(res.total).toBe(2);
      const where = service.prisma.supplierListing.findMany.mock.calls[0][0].where;
      expect(where.status).toBe("INACTIVE");
      expect(where.AND[0].item.OR).toEqual(expect.arrayContaining([{ name: { contains: "door" } }, { brand: { contains: "door" } }]));
      const groupWhere = service.prisma.supplierListing.groupBy.mock.calls[0][0].where;
      expect(groupWhere.status).toBeUndefined();
      expect(groupWhere.AND).toEqual(where.AND);

      const low = make();
      const lowRes = await low.findAll("u1", paging, { lowStock: true });
      expect(lowRes.total).toBe(4);
      expect(low.prisma.supplierListing.findMany.mock.calls[0][0].where.stock).toEqual({ lte: 5 });
    });

    it("findAvailableItems is unchanged without search/limit", async () => {
      const service = make();
      await service.findAvailableItems("u1");
      const args = service.prisma.item.findMany.mock.calls[0][0];
      expect(args.take).toBeUndefined();
      expect(args.where.AND).toBeUndefined();
      expect(args.include).toEqual({ category: true });
      expect(args.select).toBeUndefined();
    });

    it("findAvailableItems compact sends only what a pricing row shows", async () => {
      const service = make();
      await service.findAvailableItems("u1", { compact: true });
      const args = service.prisma.item.findMany.mock.calls[0][0];
      expect(args.include).toBeUndefined();
      expect(args.select).toEqual({
        id: true,
        name: true,
        nameAr: true,
        brand: true,
        category: { select: { id: true, name: true, nameAr: true } },
      });
      // Same rule as the full list: active items this supplier does not list yet.
      expect(args.where).toEqual({ isActive: true, supplierListings: { none: { supplierId: "s1" } } });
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
      service.prisma = {
        returnRequest: {
          findMany: jest.fn().mockResolvedValue([]),
          count: jest.fn(),
          groupBy: jest.fn().mockResolvedValue([
            { status: "REQUESTED", _count: { _all: 2 } },
            { status: "UNDER_REVIEW", _count: { _all: 1 } },
            { status: "COMPLETED", _count: { _all: 5 } },
          ]),
        },
      };
      service.logger = { error: jest.fn() };
      return service;
    };

    it("returns the plain array without paging", async () => {
      const service = make();
      expect(await service.getTraderReturns("t1", {})).toEqual([]);
      expect(service.prisma.returnRequest.groupBy).not.toHaveBeenCalled();
      expect(service.prisma.returnRequest.findMany.mock.calls[0][0].take).toBeUndefined();
    });

    it("returns the page envelope with counts; a status list filters but every bucket is counted", async () => {
      const service = make();
      const res = await service.getTraderReturns("t1", { status: ["REQUESTED", "UNDER_REVIEW"], search: ["RET-1"] }, paging);
      expect(res).toEqual({
        items: [],
        total: 3,
        page: 2,
        limit: 10,
        counts: { all: 8, REQUESTED: 2, UNDER_REVIEW: 1, APPROVED: 0, PROCESSING: 0, COMPLETED: 5, REJECTED: 0, CANCELLED: 0 },
      });
      const args = service.prisma.returnRequest.findMany.mock.calls[0][0];
      expect(args).toMatchObject({ skip: 10, take: 10, where: { traderId: "t1", status: { in: ["REQUESTED", "UNDER_REVIEW"] } } });
      expect(args.where.AND[0].OR).toEqual(expect.arrayContaining([{ returnNumber: { contains: "RET-1" } }]));
      const groupWhere = service.prisma.returnRequest.groupBy.mock.calls[0][0].where;
      expect(groupWhere.status).toBeUndefined();
      expect(groupWhere.AND).toEqual(args.where.AND);
      expect(service.prisma.returnRequest.count).not.toHaveBeenCalled();
    });

    it("keeps a single status as an equality filter", async () => {
      const service = make();
      await service.getTraderReturns("t1", { status: "PENDING" as any });
      expect(service.prisma.returnRequest.findMany.mock.calls[0][0].where).toEqual({ traderId: "t1", status: "PENDING" });
    });
  });
});

describe("list query parsing", () => {
  it("parseSearchWords trims, splits, caps words and normalises Arabic digits", () => {
    expect(parseSearchWords(undefined)).toEqual([]);
    expect(parseSearchWords("   ")).toEqual([]);
    expect(parseSearchWords(" a  b c d e f g ")).toEqual(["a", "b", "c", "d", "e"]);
    expect(parseSearchWords("ORD-١٢٣")).toEqual(["ORD-123"]);
    expect(parseSearchWords("x".repeat(60))).toEqual(["x".repeat(50)]);
  });

  it("parseSearchWords rejects arrays and overlong input", () => {
    expect(() => parseSearchWords(["a", "b"])).toThrow(BadRequestException);
    expect(() => parseSearchWords("a".repeat(101))).toThrow(BadRequestException);
  });

  it("parseStatusList accepts one, a comma list or a repeated param; rejects unknown values", () => {
    const allowed = ["A", "B", "C"] as const;
    expect(parseStatusList(undefined, allowed)).toBeUndefined();
    expect(parseStatusList("", allowed)).toBeUndefined();
    expect(parseStatusList("B", allowed)).toEqual(["B"]);
    expect(parseStatusList("C, A,A", allowed)).toEqual(["A", "C"]);
    expect(parseStatusList(["B", "A"], allowed)).toEqual(["A", "B"]);
    expect(() => parseStatusList("A,Z", allowed)).toThrow(BadRequestException);
  });

  it("parseBooleanFlag", () => {
    expect(parseBooleanFlag("x", undefined)).toBeUndefined();
    expect(parseBooleanFlag("x", "true")).toBe(true);
    expect(parseBooleanFlag("x", "0")).toBe(false);
    expect(() => parseBooleanFlag("x", "yes")).toThrow(BadRequestException);
  });

  it("statusCounts / totalFromCounts", () => {
    const counts = statusCounts([{ status: "A", _count: { _all: 2 } }, { status: "Z", _count: { _all: 9 } }], ["A", "B"]);
    expect(counts).toEqual({ all: 2, A: 2, B: 0 });
    expect(totalFromCounts(counts)).toBe(2);
    expect(totalFromCounts(counts, ["B"])).toBe(0);
  });
});
