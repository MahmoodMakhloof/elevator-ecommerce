import { SubOrdersService } from "./sub-orders.service";

describe("SubOrdersService — failed-delivery wallet penalty", () => {
  it("applies a DEBIT of the configured penalty amount on customer-fault failure", async () => {
    const walletService = { applyEntry: jest.fn().mockResolvedValue({ balanceAfter: -500 }) };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.walletService = walletService;
    service.prisma = {
      systemSetting: { findUnique: jest.fn().mockResolvedValue({ key: "wallet_penalty_failed_delivery_egp", value: "500" }) },
    };
    await service.applyFailedDeliveryPenalty("u1", "so1");
    expect(walletService.applyEntry).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", type: "DEBIT", reason: "PENALTY_FAILED_DELIVERY", amount: 500, reference: "so1", createdById: "SYSTEM" }),
    );
  });

  it("does nothing when the penalty setting is 0", async () => {
    const walletService = { applyEntry: jest.fn() };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.walletService = walletService;
    service.prisma = { systemSetting: { findUnique: jest.fn().mockResolvedValue({ value: "0" }) } };
    await service.applyFailedDeliveryPenalty("u1", "so1");
    expect(walletService.applyEntry).not.toHaveBeenCalled();
  });
});
