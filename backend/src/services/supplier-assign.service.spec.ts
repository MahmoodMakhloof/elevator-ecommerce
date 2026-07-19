import { Test, TestingModule } from "@nestjs/testing";
import { HttpException } from "@nestjs/common";
import { SupplierAssignService } from "./supplier-assign.service";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Regression tests for the automatic (re)assignment picker used after trader
 * rejections/timeouts. Eligibility is enforced in the query itself: listings
 * of deactivated or unverified traders must never reach scoring, mirroring
 * PricingEngineService.getItemPrice and OrdersService.planSuppliersForOrder.
 */
describe("SupplierAssignService.assignSupplier", () => {
  let service: SupplierAssignService;

  const mockPrisma = {
    supplierListing: {
      findMany: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
    orderAssignment: {
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupplierAssignService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<SupplierAssignService>(SupplierAssignService);
    jest.clearAllMocks();
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
  });

  it("only queries ACTIVE listings of active AND verified traders", async () => {
    mockPrisma.supplierListing.findMany.mockResolvedValue([
      {
        id: "listing-1",
        itemId: "item-1",
        supplierId: "trader-1",
        supplierPrice: 100,
        stock: 5,
        leadTimeDays: 1,
        shippingCost: 0,
        status: "ACTIVE",
      },
    ]);

    const result = await service.assignSupplier("item-1", 1);

    expect(mockPrisma.supplierListing.findMany).toHaveBeenCalledWith({
      where: {
        itemId: "item-1",
        status: "ACTIVE",
        supplier: { isActive: true, isVerified: true },
      },
    });
    expect(result.supplierId).toBe("trader-1");
  });

  it("throws SERVICE_UNAVAILABLE when no eligible listing exists", async () => {
    // The eligibility filter is in the where clause, so disabled-trader
    // listings come back as an empty result set.
    mockPrisma.supplierListing.findMany.mockResolvedValue([]);

    await expect(service.assignSupplier("item-1", 1)).rejects.toBeInstanceOf(
      HttpException
    );
  });

  it("uses effective availability (stock - reservedStock) when selecting a supplier", async () => {
    mockPrisma.supplierListing.findMany.mockResolvedValue([
      {
        id: "listing-over-reserved",
        itemId: "item-1",
        supplierId: "trader-over-reserved",
        supplierPrice: 90,
        stock: 5,
        reservedStock: 5,
        leadTimeDays: 1,
        shippingCost: 0,
        status: "ACTIVE",
      },
      {
        id: "listing-available",
        itemId: "item-1",
        supplierId: "trader-available",
        supplierPrice: 110,
        stock: 5,
        reservedStock: 1,
        leadTimeDays: 1,
        shippingCost: 0,
        status: "ACTIVE",
      },
    ]);

    const result = await service.assignSupplier("item-1", 4);

    // First supplier has 0 effective availability (5 - 5), second has 4 (5 - 1).
    expect(result.supplierId).toBe("trader-available");
  });

  it("uses the supplied transaction client for reads and writes", async () => {
    const txClient = {
      supplierListing: { findMany: jest.fn().mockResolvedValue([]) },
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      orderAssignment: { create: jest.fn() },
    };

    await expect(
      service.assignSupplier("item-1", 1, "order-1", {}, txClient as any)
    ).rejects.toBeInstanceOf(HttpException);

    expect(txClient.supplierListing.findMany).toHaveBeenCalled();
    expect(mockPrisma.supplierListing.findMany).not.toHaveBeenCalled();
  });
});
