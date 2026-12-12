import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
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
 * Who may read and drive a marketplace order.
 *
 * Both scoping helpers used to be written as "CUSTOMER does X, TRADER does Y,
 * everything else falls through", which silently handed FINANCE and
 * CABIN_MANUFACTURER — and any TRADER whose profile row was missing — an
 * unscoped query over every order in the platform. These tests pin the
 * default-deny shape so a new UserRole can never inherit full access again.
 */
describe("OrdersService authorization", () => {
  let service: OrdersService;

  const mockPrisma = {
    order: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    traderProfile: {
      findUnique: jest.fn(),
    },
    subOrder: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    orderItem: { findMany: jest.fn().mockResolvedValue([]) },
    supplierListing: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    $transaction: jest.fn((fn: any) => fn(mockPrisma)),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };

  /**
   * An order placed by customer-1 for an item that trader-listing-owner
   * `trader-outsider` happens to also stock. Nobody has been assigned a
   * sub-order for it yet.
   */
  const orderListedByOutsider = {
    id: "order-1",
    orderNumber: "ORD-1",
    userId: "customer-1",
    traderId: null,
    status: "CONFIRMED",
    subOrders: [],
    orderItems: [
      {
        item: {
          supplierListings: [
            { supplierId: "trader-outsider", status: "ACTIVE" },
          ],
        },
      },
    ],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: 'asset-1' }, url })), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: { notifyOrderStatusChanged: jest.fn() } },
        { provide: ActivityLogsService, useValue: { logOrderStatusChanged: jest.fn() } },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
        {
          provide: WalletService,
          useValue: {
            applyEntryTx: jest
              .fn()
              .mockResolvedValue({ transactionId: 'wtx', balanceAfter: 0 }),
          },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.order.findMany.mockResolvedValue([]);
    mockPrisma.subOrder.count.mockResolvedValue(0);
    mockPrisma.subOrder.findMany.mockResolvedValue([]);
  });

  // ─────────────────────────── findAll ───────────────────────────

  describe("findAll", () => {
    it("scopes a CUSTOMER to their own orders", async () => {
      await service.findAll("customer-1", "CUSTOMER");
      expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "customer-1" } }),
      );
    });

    it("scopes a TRADER to orders holding one of their sub-orders", async () => {
      mockPrisma.traderProfile.findUnique.mockResolvedValue({ id: "trader-1" });
      await service.findAll("trader-user-1", "TRADER");
      expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { subOrders: { some: { traderId: "trader-1" } } },
        }),
      );
    });

    it("lets an ADMIN see every order", async () => {
      await service.findAll("admin-1", "ADMIN");
      expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });

    it("returns the full list unless a limit is asked for", async () => {
      await service.findAll("admin-1", "ADMIN");
      expect(mockPrisma.order.findMany.mock.calls[0][0]).not.toHaveProperty("take");
      await service.findAll("admin-1", "ADMIN", 8);
      expect(mockPrisma.order.findMany.mock.calls[1][0]).toMatchObject({ take: 8, orderBy: { createdAt: "desc" } });
    });

    it("never loads supplier listings into the list, for any role", async () => {
      await service.findAll("admin-1", "ADMIN");
      await service.findAll("customer-1", "CUSTOMER");
      for (const [args] of mockPrisma.order.findMany.mock.calls) {
        expect(JSON.stringify(args.include)).not.toContain("supplierListings");
      }
    });

    it("returns nothing for a TRADER with no profile row (never every order)", async () => {
      mockPrisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.findAll("trader-user-1", "TRADER")).resolves.toEqual([]);
      expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
    });

    it.each(["FINANCE", "CABIN_MANUFACTURER", "SOME_FUTURE_ROLE"])(
      "returns nothing for %s instead of every order in the platform",
      async (role) => {
        await expect(service.findAll("user-1", role)).resolves.toEqual([]);
        expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
      },
    );
  });

  // ─────────────────────────── findOne ───────────────────────────

  describe("findOne", () => {
    beforeEach(() => {
      mockPrisma.order.findUnique.mockResolvedValue({ ...orderListedByOutsider });
    });

    it("lets the owning CUSTOMER read their order", async () => {
      await expect(
        service.findOne("order-1", "customer-1", "CUSTOMER"),
      ).resolves.toMatchObject({ id: "order-1" });
    });

    it("404s another CUSTOMER", async () => {
      await expect(
        service.findOne("order-1", "customer-2", "CUSTOMER"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("lets an ADMIN read any order", async () => {
      await expect(
        service.findOne("order-1", "admin-1", "ADMIN"),
      ).resolves.toMatchObject({ id: "order-1" });
    });

    it("404s a TRADER who merely stocks the item but was never assigned it", async () => {
      mockPrisma.traderProfile.findUnique.mockResolvedValue({ id: "trader-outsider" });
      mockPrisma.order.findMany.mockResolvedValue([]);

      await expect(
        service.findOne("order-1", "trader-user-1", "TRADER"),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "order-1", subOrders: { some: { traderId: "trader-outsider" } } },
        }),
      );
    });

    it("lets a TRADER holding a sub-order on the order read their part of it", async () => {
      mockPrisma.traderProfile.findUnique.mockResolvedValue({ id: "trader-assigned" });
      mockPrisma.order.findMany.mockResolvedValue([
        { ...orderListedByOutsider, user: { name: "C", phone: "1" }, subOrders: [] },
      ]);

      await expect(
        service.findOne("order-1", "trader-user-1", "TRADER"),
      ).resolves.toMatchObject({ id: "order-1" });
    });

    // The checkout-time Order.traderId is only a pre-selection; the work goes
    // out through sub-orders, possibly to someone else. It grants nothing.
    it("404s the checkout pre-selected supplier who holds no sub-order", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        ...orderListedByOutsider,
        traderId: "trader-legacy",
      });
      mockPrisma.traderProfile.findUnique.mockResolvedValue({ id: "trader-legacy" });
      mockPrisma.order.findMany.mockResolvedValue([]);

      await expect(
        service.findOne("order-1", "trader-user-1", "TRADER"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("404s a TRADER with no profile row", async () => {
      mockPrisma.traderProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.findOne("order-1", "trader-user-1", "TRADER"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it.each(["FINANCE", "CABIN_MANUFACTURER", "SOME_FUTURE_ROLE"])(
      "404s %s on a marketplace order",
      async (role) => {
        await expect(
          service.findOne("order-1", "user-1", role),
        ).rejects.toBeInstanceOf(NotFoundException);
      },
    );
  });

  // ───────────────────────── updateStatus ─────────────────────────

  describe("updateStatus", () => {
    it.each(["TRADER", "FINANCE", "CABIN_MANUFACTURER", "SOME_FUTURE_ROLE"])(
      "refuses %s — only an admin drives the parent order",
      async (role) => {
        mockPrisma.order.findUnique.mockResolvedValue({
          ...orderListedByOutsider,
          traderId: "trader-legacy",
        });
        mockPrisma.traderProfile.findUnique.mockResolvedValue({ id: "trader-legacy" });
        mockPrisma.subOrder.count.mockResolvedValue(1);

        await expect(
          service.updateStatus("order-1", "CANCELLED" as any, "user-1", role),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(mockPrisma.order.update).not.toHaveBeenCalled();
      },
    );
  });
});
