import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, BadRequestException } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { SupplierAssignService } from "../services/supplier-assign.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { ShippingCostService } from "../shipping/shipping-cost.service";
import { SectionsService } from "../sections/sections.service";
import { InvoiceService } from "../payments/invoice.service";
import { LoyaltyService } from "../loyalty/loyalty.service";
import { POLICY_KEYS } from "../common/platform-settings.util";

/**
 * Fake-order protection (BREAK-THE-SYSTEM case 3): tiered COD caps and the
 * blocked-customer ordering gate.
 */
describe("OrdersService COD cap + ordering block", () => {
  let service: OrdersService;

  const mockPrisma = {
    user: { findUnique: jest.fn() },
    order: {
      count: jest.fn(),
      aggregate: jest.fn(),
    },
    systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: {} },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.systemSetting.findMany.mockResolvedValue([]); // defaults apply
  });

  describe("assertCustomerCanOrder", () => {
    it("passes for a non-blocked customer", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ orderingBlockedAt: null });
      await expect(
        (service as any).assertCustomerCanOrder("u1")
      ).resolves.toBeUndefined();
    });

    it("403s for a blocked customer", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        orderingBlockedAt: new Date(),
      });
      await expect(
        (service as any).assertCustomerCanOrder("u1")
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("assertWithinCodCap", () => {
    it("allows a new customer within the base cap (defaults: 20000)", async () => {
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).assertWithinCodCap("u1", 15000)
      ).resolves.toBeUndefined();
    });

    it("rejects a new customer above the base cap", async () => {
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).assertWithinCodCap("u1", 25000)
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("counts outstanding undelivered orders toward exposure", async () => {
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 12000 } });
      await expect(
        (service as any).assertWithinCodCap("u1", 10000) // 22000 > 20000
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockPrisma.order.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: "u1",
            status: { notIn: ["DELIVERED", "CANCELLED"] },
          },
        })
      );
    });

    it("raises the cap by the step per delivered order (20000 + 2*10000)", async () => {
      mockPrisma.order.count.mockResolvedValue(2);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).assertWithinCodCap("u1", 39000)
      ).resolves.toBeUndefined();
      await expect(
        (service as any).assertWithinCodCap("u1", 41000)
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("never exceeds the absolute ceiling", async () => {
      mockPrisma.order.count.mockResolvedValue(1000); // would imply a 10M cap
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).assertWithinCodCap("u1", 200001) // > 200000 ceiling
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("is disabled entirely when the base cap setting is 0", async () => {
      mockPrisma.systemSetting.findMany.mockResolvedValue([
        { key: POLICY_KEYS.COD_CAP_NEW_CUSTOMER, value: "0" },
      ]);
      await expect(
        (service as any).assertWithinCodCap("u1", 99999999)
      ).resolves.toBeUndefined();
      expect(mockPrisma.order.count).not.toHaveBeenCalled();
    });
  });
});
