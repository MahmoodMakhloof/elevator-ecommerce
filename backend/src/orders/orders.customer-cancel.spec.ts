import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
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
import { WalletService } from "../wallet/wallet.service";
import { UploadedAssetService } from "../upload/uploaded-asset.service";

/**
 * A buyer calling off their own order.
 *
 * updateStatus refuses every non-admin, so there was no way for a customer to
 * cancel anything — every change of mind became a support ticket, and the
 * realistic alternative (refusing the courier) is recorded as a
 * customer-fault failed delivery that feeds trust-blocking. The platform
 * penalised customers for a cancellation it gave them no way to perform.
 */
describe("OrdersService.cancelOwnOrder", () => {
  let service: OrdersService;
  let prisma: any;
  let subOrders: any;

  const build = async (order: Record<string, any> | null) => {
    prisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockResolvedValue({}),
      },
      traderProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      subOrder: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      orderItem: { findMany: jest.fn().mockResolvedValue([]) },
      supplierListing: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      customerWallet: { upsert: jest.fn().mockResolvedValue({ id: "w1" }) },
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    subOrders = { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: 'asset-1' }, url })), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { notifyOrderStatusChanged: jest.fn(), create: jest.fn() } },
        { provide: ActivityLogsService, useValue: { logOrderStatusChanged: jest.fn() } },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: subOrders },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
        { provide: WalletService, useValue: { applyEntryTx: jest.fn() } },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  };

  const ownOrder = (status: string) => ({
    id: "order-1",
    orderNumber: "ORD-1",
    userId: "customer-1",
    traderId: null,
    status,
    orderItems: [],
    subOrders: [],
  });

  it.each(["PENDING", "CONFIRMED"])(
    "cancels the buyer's own %s order and releases the reservation",
    async (status) => {
      await build(ownOrder(status));

      await service.cancelOwnOrder("order-1", "customer-1");

      const update = prisma.order.update.mock.calls.find(
        (c: any[]) => c[0]?.data?.status === "CANCELLED",
      );
      expect(update).toBeDefined();
      expect(subOrders.cancelOpenSubOrdersInTx).toHaveBeenCalledWith(
        prisma,
        "order-1",
        "Order cancelled by the customer",
      );
    },
  );

  it("404s someone else's order without confirming it exists", async () => {
    await build(ownOrder("PENDING"));

    await expect(
      service.cancelOwnOrder("order-1", "customer-2"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it.each(["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"])(
    "refuses once the order is %s — that is a conversation, not a button",
    async (status) => {
      await build(ownOrder(status));

      await expect(
        service.cancelOwnOrder("order-1", "customer-1"),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.order.update).not.toHaveBeenCalled();
    },
  );

  it("404s an order that does not exist", async () => {
    await build(null);

    await expect(
      service.cancelOwnOrder("nope", "customer-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
