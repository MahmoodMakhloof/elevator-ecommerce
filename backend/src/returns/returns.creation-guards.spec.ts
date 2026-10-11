import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException } from "@nestjs/common";
import { ReturnsService } from "./returns.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { WalletService } from "../wallet/wallet.service";
import { OrderStatus, PaymentStatus } from "@prisma/client";

/**
 * Regression tests for return-creation guards documented in
 * audit report 08-delivery-notes-returns.md.
 *
 * These tests verify that:
 *   - Returns are rejected on unpaid orders (except shipping-error returns).
 *   - Return window is based on SubOrder.deliveredAt, not order.updatedAt.
 *   - Aggregate already-returned quantities per order item are enforced.
 */

describe("ReturnsService creation guards", () => {
  let service: ReturnsService;
  let prisma: any;

  const userId = "user-1";
  const orderId = "order-1";

  const baseOrder = {
    id: orderId,
    userId,
    status: OrderStatus.DELIVERED,
    paymentStatus: PaymentStatus.PAID,
    orderNumber: "ORD-1",
    updatedAt: new Date(),
    orderItems: [
      { id: "oi-1", quantity: 5, item: { id: "item-1", name: "Door" } },
    ],
    subOrders: [
      {
        id: "so-1",
        traderId: "trader-1",
        status: "DELIVERED",
        deliveredAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
        subOrderItems: [{ orderItemId: "oi-1" }],
        trader: { id: "trader-1" },
      },
    ],
    user: { id: userId, name: "Customer" },
    trader: { id: "trader-1" },
  };

  beforeEach(() => {
    prisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue(baseOrder),
      },
      returnRequestItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      returnRequest: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(async (args: any) => ({
          id: "ret-1",
          ...args.data,
          order: { orderItems: baseOrder.orderItems },
          returnItems: args.data.returnItems?.create || [],
          trader: { user: { id: "trader-user-1", name: "Trader" } },
          user: { id: userId, name: "Customer" },
        })),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      systemSetting: {
        findUnique: jest.fn().mockResolvedValue({ value: "14" }),
      },
      notification: {
        create: jest.fn(),
      },
    };
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReturnsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        { provide: OrdersService, useValue: {} },
        { provide: CommissionService, useValue: {} },
        { provide: WalletService, useValue: {} },
      ],
    }).compile();

    service = module.get<ReturnsService>(ReturnsService);
  });

  it("CRITICAL: rejects return on unpaid order", async () => {
    prisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      paymentStatus: PaymentStatus.PENDING,
    });

    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Defective",
        items: [{ orderItemId: "oi-1", quantity: 1 }],
      })
    ).rejects.toThrow(BadRequestException);
  });

  it("HIGH: allows shipping-error return on unpaid order", async () => {
    prisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      paymentStatus: PaymentStatus.PENDING,
    });

    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Wrong item shipped",
        isShippingError: true,
        items: [{ orderItemId: "oi-1", quantity: 1 }],
      })
    ).resolves.toBeDefined();
  });

  it("HIGH: return window uses subOrder.deliveredAt, not order.updatedAt", async () => {
    // order.updatedAt is recent, but deliveredAt is 20 days ago (> 14 day window).
    const oldDeliveredAt = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    prisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      updatedAt: new Date(),
      subOrders: [
        {
          ...baseOrder.subOrders[0],
          deliveredAt: oldDeliveredAt,
        },
      ],
    });

    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Defective",
        items: [{ orderItemId: "oi-1", quantity: 1 }],
      })
    ).rejects.toThrow(/Return window has expired/);
  });

  it("CRITICAL: rejects return when aggregate quantity exceeds purchased quantity", async () => {
    // A previous non-cancelled return already requested 3 of the 5 units.
    prisma.returnRequestItem.findMany.mockResolvedValue([
      { orderItemId: "oi-1", quantity: 3 },
    ]);

    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Defective",
        items: [{ orderItemId: "oi-1", quantity: 3 }],
      })
    ).rejects.toThrow(/exceeds remaining returnable quantity/);
  });

  it("CRITICAL: allows return when aggregate quantity is within purchased quantity", async () => {
    prisma.returnRequestItem.findMany.mockResolvedValue([
      { orderItemId: "oi-1", quantity: 2 },
    ]);

    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Defective",
        items: [{ orderItemId: "oi-1", quantity: 3 }],
      })
    ).resolves.toBeDefined();
  });

  it("CRITICAL: rejects duplicate order-item lines in one request", async () => {
    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Defective",
        items: [
          { orderItemId: "oi-1", quantity: 3 },
          { orderItemId: "oi-1", quantity: 3 },
        ],
      })
    ).rejects.toThrow(/more than once/);
    expect(prisma.returnRequest.create).not.toHaveBeenCalled();
  });

  it("CRITICAL: checks remaining quantity under an order row lock", async () => {
    await service.createReturnRequest(userId, {
      orderId,
      reason: "Defective",
      items: [{ orderItemId: "oi-1", quantity: 1 }],
    });
    expect(prisma.$transaction).toHaveBeenCalled();
    const locked = prisma.$queryRaw.mock.calls.some((call: any) => {
      const sql = String(call[0] || "").toLowerCase();
      return sql.includes("for update") && sql.includes("orders");
    });
    expect(locked).toBe(true);
  });

  it("HIGH: rejects an exchange quantity above the returned quantity", async () => {
    await expect(
      service.createReturnRequest(userId, {
        orderId,
        reason: "Defective",
        items: [
          { orderItemId: "oi-1", quantity: 1, exchangeItemId: "item-1", exchangeQuantity: 4 },
        ],
      })
    ).rejects.toThrow(/Exchange quantity cannot exceed/);
  });

  it("HIGH: the customer response carries no supplier identity, cost or notes", async () => {
    prisma.returnRequest.create.mockImplementation(async (args: any) => ({
      id: "ret-1",
      ...args.data,
      notes: "supplier says customer broke it",
      order: {
        traderId: "trader-1",
        adminMargin: 20,
        internalSupplierPrice: 80,
        orderItems: [{ id: "oi-1", internalSupplierPrice: 80, adminMargin: 20, reservedSupplierId: "trader-1" }],
      },
      returnItems: [{ orderItem: { id: "oi-1", internalSupplierPrice: 80, reservedSupplierId: "trader-1" } }],
      trader: { user: { id: "trader-user-1", name: "Trader", email: "t@x.com" } },
      user: { id: userId, name: "Customer" },
    }));
    const res = await service.createReturnRequest(userId, {
      orderId,
      reason: "Defective",
      items: [{ orderItemId: "oi-1", quantity: 1 }],
    });
    const json = JSON.stringify(res);
    for (const key of ["traderId", "trader", "internalSupplierPrice", "adminMargin", "reservedSupplierId"]) {
      expect(json).not.toContain(`"${key}"`);
    }
    expect(json).not.toContain("supplier says");
  });
});
