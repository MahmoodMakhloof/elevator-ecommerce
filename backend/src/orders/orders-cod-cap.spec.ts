import { Test, TestingModule } from "@nestjs/testing";
import {
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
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
 * Fake-order protection (BREAK-THE-SYSTEM case 3): tiered COD caps with a
 * mandatory deposit on over-cap orders, and the blocked-customer ordering gate.
 *
 * Over-cap orders are NOT rejected — they are created without supplier
 * assignment and require a deposit (same philosophy as cabin orders): zero
 * free risk, but no lost revenue from legitimate large buyers.
 */
describe("OrdersService COD cap + deposit + ordering block", () => {
  let service: OrdersService;

  const mockPrisma = {
    user: { findUnique: jest.fn() },
    order: {
      count: jest.fn(),
      aggregate: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    notification: { create: jest.fn() },
    systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
  };

  const mockSubOrders = { createSubOrdersForOrder: jest.fn() };
  const mockNotifications = { create: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: mockSubOrders },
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

  describe("computeDepositRequirement", () => {
    it("no deposit for a new customer within the base cap (defaults: 20000)", async () => {
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).computeDepositRequirement("u1", 15000)
      ).resolves.toBeNull();
    });

    it("requires the default 25% deposit above the base cap", async () => {
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).computeDepositRequirement("u1", 25000)
      ).resolves.toEqual({ percent: 0.25, amount: 6250, cap: 20000 });
    });

    it("counts outstanding undelivered orders toward exposure", async () => {
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 12000 } });
      // 12000 outstanding + 10000 = 22000 > 20000 → deposit on the new order
      await expect(
        (service as any).computeDepositRequirement("u1", 10000)
      ).resolves.toEqual({ percent: 0.25, amount: 2500, cap: 20000 });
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
        (service as any).computeDepositRequirement("u1", 39000)
      ).resolves.toBeNull();
      await expect(
        (service as any).computeDepositRequirement("u1", 41000)
      ).resolves.toEqual({ percent: 0.25, amount: 10250, cap: 40000 });
    });

    it("never exceeds the absolute ceiling", async () => {
      mockPrisma.order.count.mockResolvedValue(1000); // would imply a 10M cap
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).computeDepositRequirement("u1", 200001)
      ).resolves.toEqual({ percent: 0.25, amount: 50000, cap: 200000 });
    });

    it("is disabled entirely when the base cap setting is 0", async () => {
      mockPrisma.systemSetting.findMany.mockResolvedValue([
        { key: POLICY_KEYS.COD_CAP_NEW_CUSTOMER, value: "0" },
      ]);
      await expect(
        (service as any).computeDepositRequirement("u1", 99999999)
      ).resolves.toBeNull();
      expect(mockPrisma.order.count).not.toHaveBeenCalled();
    });

    it("falls back to a hard rejection when the deposit percent is 0", async () => {
      mockPrisma.systemSetting.findMany.mockResolvedValue([
        { key: POLICY_KEYS.ORDER_DEPOSIT_PERCENT, value: "0" },
      ]);
      mockPrisma.order.count.mockResolvedValue(0);
      mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
      await expect(
        (service as any).computeDepositRequirement("u1", 25000)
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("confirmDeposit", () => {
    const pendingOrder = {
      id: "o1",
      orderNumber: "ORD-1",
      userId: "u1",
      status: "PENDING",
      depositStatus: "PENDING",
      depositAmount: 6250,
      currency: "EGP",
    };

    it("404s for an unknown order", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(null);
      await expect(
        service.confirmDeposit("nope", "admin-1")
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("400s when the order does not require a deposit", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        ...pendingOrder,
        depositStatus: "NOT_REQUIRED",
      });
      await expect(
        service.confirmDeposit("o1", "admin-1")
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("is idempotent when already confirmed", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        ...pendingOrder,
        depositStatus: "CONFIRMED",
      });
      await service.confirmDeposit("o1", "admin-1");
      expect(mockPrisma.order.update).not.toHaveBeenCalled();
      expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
    });

    it("confirms, releases the order to suppliers, and notifies the customer", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(pendingOrder);
      mockPrisma.order.update.mockResolvedValue({
        ...pendingOrder,
        status: "CONFIRMED",
        depositStatus: "CONFIRMED",
      });

      await service.confirmDeposit("o1", "admin-1");

      expect(mockPrisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "o1" },
          data: expect.objectContaining({
            depositStatus: "CONFIRMED",
            depositConfirmedBy: "admin-1",
            status: "CONFIRMED",
          }),
        })
      );
      expect(mockSubOrders.createSubOrdersForOrder).toHaveBeenCalledWith("o1");
      expect(mockNotifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "u1" })
      );
    });

    it("still confirms when supplier assignment fails (assignment is retryable)", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(pendingOrder);
      mockPrisma.order.update.mockResolvedValue({
        ...pendingOrder,
        status: "CONFIRMED",
        depositStatus: "CONFIRMED",
      });
      mockSubOrders.createSubOrdersForOrder.mockRejectedValue(
        new BadRequestException("No available traders")
      );

      await expect(service.confirmDeposit("o1", "admin-1")).resolves.toBeTruthy();
    });
  });

  describe("waiveDeposit", () => {
    it("400s when the deposit is not pending", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: "o1",
        depositStatus: "CONFIRMED",
      });
      await expect(
        service.waiveDeposit("o1", "admin-1")
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("waives, releases the order to suppliers", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: "o1",
        orderNumber: "ORD-1",
        userId: "u1",
        status: "PENDING",
        depositStatus: "PENDING",
        depositAmount: 6250,
        currency: "EGP",
      });
      mockPrisma.order.update.mockResolvedValue({
        id: "o1",
        status: "CONFIRMED",
        depositStatus: "WAIVED",
      });

      await service.waiveDeposit("o1", "admin-1");

      expect(mockPrisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "o1" },
          data: expect.objectContaining({
            depositStatus: "WAIVED",
            depositConfirmedBy: "admin-1",
            status: "CONFIRMED",
          }),
        })
      );
      expect(mockSubOrders.createSubOrdersForOrder).toHaveBeenCalledWith("o1");
    });
  });
});
