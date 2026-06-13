import { CommissionService } from "./commission.service";

/**
 * Case 7: a SHIPPED sub-order cancelled through customer fault wasted real
 * shipping money the supplier already paid (COD: he collected nothing). We
 * compensate him with a negative ACCRUED commission record + a
 * SHIPPING_COMPENSATION ledger entry, which reduces his outstanding balance now
 * and shows as a credit line in the next monthly invoice.
 */
describe("creditShippingCompensation", () => {
  function buildService() {
    const tx: any = {
      commissionLedgerEntry: {
        findFirst: jest.fn().mockResolvedValue({ balanceAfter: 500 }),
        create: jest.fn().mockResolvedValue({}),
      },
      commissionRecord: { create: jest.fn().mockResolvedValue({ id: "cr-1", margin: -120 }) },
      traderProfile: { update: jest.fn().mockResolvedValue({}) },
    };
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(tx)),
      commissionRecord: { findFirst: jest.fn().mockResolvedValue(null) },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = Object.create(CommissionService.prototype) as any;
    service.prisma = prisma;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    service.checkCreditLimit = jest.fn().mockResolvedValue(undefined);
    return { service, prisma, tx };
  }

  const params = {
    subOrderId: "so-1",
    traderId: "trader-1",
    orderId: "order-1",
    shippingCost: 120,
    reason: "CLIENT_REFUSED",
  };

  it("writes a negative ACCRUED record, ledger credit and balance decrement", async () => {
    const { service, tx } = buildService();
    const result = await service.creditShippingCompensation(params);
    expect(result).toEqual(expect.objectContaining({ credited: 120 }));
    expect(tx.commissionRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        subOrderId: "so-1",
        traderId: "trader-1",
        margin: -120,
        priceMargin: -120,
        supplierCommission: 0,
        status: "ACCRUED",
      }),
    });
    expect(tx.traderProfile.update).toHaveBeenCalledWith({
      where: { id: "trader-1" },
      data: { commissionBalance: { decrement: 120 } },
    });
    expect(tx.commissionLedgerEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entryType: "SHIPPING_COMPENSATION",
        amount: -120,
        balanceBefore: 500,
        balanceAfter: 380,
      }),
    });
    expect(service.checkCreditLimit).toHaveBeenCalledWith("trader-1");
  });

  it("is idempotent — skips when a compensation record already exists for the sub-order", async () => {
    const { service, prisma, tx } = buildService();
    prisma.commissionRecord.findFirst.mockResolvedValue({ id: "existing" });
    const result = await service.creditShippingCompensation(params);
    expect(result).toBeNull();
    expect(tx.commissionRecord.create).not.toHaveBeenCalled();
  });

  it("skips zero/negative shipping cost", async () => {
    const { service, tx } = buildService();
    expect(await service.creditShippingCompensation({ ...params, shippingCost: 0 })).toBeNull();
    expect(tx.commissionRecord.create).not.toHaveBeenCalled();
  });

  it("notifies the trader about the credit", async () => {
    const { service, prisma } = buildService();
    await service.creditShippingCompensation(params);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ traderId: "trader-1", type: "SYSTEM_ALERT" }),
    });
  });
});
