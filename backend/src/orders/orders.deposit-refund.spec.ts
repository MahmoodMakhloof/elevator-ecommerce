import { Test, TestingModule } from "@nestjs/testing";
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
 * Cancelling an order the platform already holds money for.
 *
 * settleDeposit only ever moved a deposit to CONFIRMED / WAIVED / back to
 * PENDING, and cancelling never touched depositStatus at all. So a customer
 * who bank-transferred (a tiered deposit, or the whole total as a 100%
 * prepayment), had it verified, and then had the order cancelled, was left
 * with the money in the platform's account, the order CANCELLED, and — for a
 * full prepayment — paymentStatus still PAID. No refund endpoint, no ledger
 * entry, no audit trail. DepositStatus.REFUNDED existed but only cabin escrow
 * ever wrote it.
 */
describe("OrdersService deposit refund on cancellation", () => {
  let service: OrdersService;
  let prisma: any;
  let wallet: any;

  const build = async (order: Record<string, any>) => {
    prisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue(order),
        // Writes land on the row, as in the database: the refund step
        // (orders/wallet-refund.ts) re-reads the order after the cancel.
        update: jest.fn(async (a: any) => Object.assign(order, a.data)),
      },
      traderProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      subOrder: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      orderItem: { findMany: jest.fn().mockResolvedValue([]) },
      supplierListing: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      customerWallet: {
        upsert: jest.fn().mockResolvedValue({ id: "wallet-1", userId: order.userId }),
      },
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn().mockResolvedValue([]),
    };

    wallet = {
      applyEntryTx: jest
        .fn()
        .mockResolvedValue({ transactionId: "wtx-1", balanceAfter: 500 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: 'asset-1' }, url })), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { notifyOrderStatusChanged: jest.fn(), create: jest.fn() } },
        { provide: ActivityLogsService, useValue: { logOrderStatusChanged: jest.fn() } },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
        { provide: WalletService, useValue: wallet },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  };

  const baseOrder = {
    id: "order-1",
    orderNumber: "ORD-1",
    userId: "customer-1",
    traderId: null,
    status: "CONFIRMED",
    orderItems: [],
    subOrders: [],
  };

  it("refunds a CONFIRMED deposit to the buyer's wallet and marks it REFUNDED", async () => {
    await build({
      ...baseOrder,
      depositStatus: "CONFIRMED",
      depositAmount: 500,
      depositPercent: 0.25,
    });

    await service.updateStatus("order-1", "CANCELLED" as any, "admin-1", "ADMIN");

    expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
    const [tx, walletId, params] = wallet.applyEntryTx.mock.calls[0];
    expect(tx).toBe(prisma); // same transaction as the cancellation
    expect(walletId).toBe("wallet-1");
    expect(params).toEqual(
      expect.objectContaining({
        type: "CREDIT",
        reason: "REFUND",
        amount: 500,
        // Credited by SYSTEM with a per-order key: a retry by anyone replays.
        createdById: "SYSTEM",
        idempotencyKey: "order-deposit-refund:order-1",
      }),
    );

    const holdUpdate = prisma.order.update.mock.calls.find(
      (c: any[]) => c[0]?.data?.depositStatus === "REFUNDED",
    );
    expect(holdUpdate[0].data).toEqual(
      expect.objectContaining({ depositStatus: "REFUNDED", walletRefundPending: false }),
    );
  });

  it("also clears paymentStatus when the whole total had been prepaid", async () => {
    await build({
      ...baseOrder,
      depositStatus: "CONFIRMED",
      depositAmount: 2000,
      depositPercent: 1,
      paymentStatus: "PAID",
    });

    await service.updateStatus("order-1", "CANCELLED" as any, "admin-1", "ADMIN");

    const holdUpdate = prisma.order.update.mock.calls.find(
      (c: any[]) => c[0]?.data?.depositStatus === "REFUNDED",
    );
    expect(holdUpdate[0].data).toEqual(
      expect.objectContaining({ paymentStatus: "REFUNDED" }),
    );
  });

  it("refunds only the wallet part of an uncompleted hold, keyed once per order", async () => {
    await build({ ...baseOrder, status: "PENDING", depositStatus: "PENDING", depositAmount: 500, depositPercent: 0.25, walletPaidAmount: 120 });

    await service.updateStatus("order-1", "CANCELLED" as any, "admin-1", "ADMIN");

    expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
    expect(wallet.applyEntryTx.mock.calls[0][2]).toEqual(
      expect.objectContaining({ amount: 120, idempotencyKey: "order-wallet-refund:order-1", createdById: "SYSTEM" }),
    );
  });

  it.each(["PENDING", "RECEIPT_SUBMITTED", "WAIVED", "NOT_REQUIRED"])(
    "refunds nothing when the deposit is %s — the platform never held the money",
    async (depositStatus) => {
      await build({ ...baseOrder, depositStatus, depositAmount: 500, depositPercent: 0.25 });

      await service.updateStatus("order-1", "CANCELLED" as any, "admin-1", "ADMIN");

      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
    },
  );

  it("refunds nothing when the order is not being cancelled", async () => {
    await build({
      ...baseOrder,
      depositStatus: "CONFIRMED",
      depositAmount: 500,
      depositPercent: 0.25,
    });

    await service.updateStatus("order-1", "SHIPPED" as any, "admin-1", "ADMIN");

    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });
});
