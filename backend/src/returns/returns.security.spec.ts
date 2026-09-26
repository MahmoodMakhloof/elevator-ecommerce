import { Test, TestingModule } from "@nestjs/testing";
import { ReturnsService } from "./returns.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { WalletService } from "../wallet/wallet.service";
import { ReturnStatus, ReturnType } from "@prisma/client";

/**
 * Over-refund and privacy guards on returns:
 *   - completion caps refund/restock per order item at the ordered quantity
 *     minus what earlier COMPLETED returns already took;
 *   - the supplier view never carries the customer's email or phone.
 */
describe("ReturnsService security", () => {
  let service: ReturnsService;
  let prisma: any;
  let wallet: any;

  const baseReturn: Record<string, any> = {
    id: "ret-2",
    traderId: "trader-1",
    userId: "customer-1",
    orderId: "order-1",
    returnType: ReturnType.REFUND_ONLY,
    status: ReturnStatus.PROCESSING,
    returnNumber: "RET-2",
    commissionReversedAt: null,
    refundedAt: null,
    notes: null,
    returnItems: [
      {
        id: "ri-2",
        orderItemId: "oi-1",
        quantity: 3,
        orderItem: { id: "oi-1", itemId: "item-1", price: 100, quantity: 5 },
      },
    ],
  };

  beforeEach(async () => {
    const row: any = { ...baseReturn, order: { id: "order-1", paymentStatus: "PAID" } };
    prisma = {
      returnRequest: {
        findUnique: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ ...row, ...data })),
      },
      // An earlier COMPLETED return already took 4 of the 5 units.
      returnRequestItem: {
        findMany: jest.fn().mockResolvedValue([{ orderItemId: "oi-1", quantity: 4 }]),
      },
      supplierListing: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      customerWallet: { upsert: jest.fn().mockResolvedValue({ id: "wallet-1" }) },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    wallet = {
      applyEntryTx: jest.fn().mockResolvedValue({ transactionId: "wtx", balanceAfter: 0 }),
      recordWalletAudit: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReturnsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        { provide: OrdersService, useValue: {} },
        {
          provide: CommissionService,
          useValue: {
            reverseCommissionForReturn: jest.fn().mockResolvedValue({ reversed: 0 }),
            reverseHeldCreditForReturn: jest.fn().mockResolvedValue({ reversed: 0 }),
            checkCreditLimit: jest.fn(),
          },
        },
        { provide: WalletService, useValue: wallet },
      ],
    }).compile();
    service = module.get(ReturnsService);
  });

  it("CRITICAL: completion refunds and restocks only the units not already returned", async () => {
    await service.adminUpdateReturnStatus("ret-2", "admin-1", {
      status: ReturnStatus.COMPLETED,
    } as any);

    // 5 ordered − 4 already completed = 1 unit, not the 3 requested.
    expect(wallet.applyEntryTx).toHaveBeenCalledWith(
      prisma,
      "wallet-1",
      expect.objectContaining({ amount: 100 })
    );
    expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { stock: { increment: 1 } } })
    );
    const lockedOrder = prisma.$queryRaw.mock.calls.some((call: any) =>
      String(call[0] || "").toLowerCase().includes("from orders")
    );
    expect(lockedOrder).toBe(true);
  });

  it("HIGH: the supplier view drops the customer's email and phone", () => {
    const view = (service as any).toTraderView(
      {
        ...baseReturn,
        user: { id: "customer-1", name: "Cust", email: "c@x.com", phone: "0100" },
        order: {
          id: "order-1",
          user: { id: "customer-1", name: "Cust", email: "c@x.com", phone: "0100" },
          orderItems: [],
        },
      },
      null
    );
    const json = JSON.stringify(view);
    expect(json).not.toContain("c@x.com");
    expect(json).not.toContain("0100");
    expect(view.user.name).toBe("Cust");
  });
});
