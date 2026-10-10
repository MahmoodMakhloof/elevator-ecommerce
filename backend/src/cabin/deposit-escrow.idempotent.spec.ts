import { DepositEscrowService } from "./deposit-escrow.service";

/**
 * Regression tests for cabin deposit escrow idempotency fixes documented in
 * audit report 09-cabin-orders.md.
 *
 * These tests verify that:
 *   - settleDeposit is idempotent — retries return the existing settled order
 *     without creating duplicate DepositTransactions or duplicate commission payments.
 *   - refundDeposit / forfeitDeposit are idempotent — retries do not create
 *     duplicate DepositTransactions.
 */

describe("DepositEscrowService idempotency fixes", () => {
  let service: DepositEscrowService;
  let prisma: any;
  let createdDepositTxs: any[] = [];

  beforeEach(() => {
    createdDepositTxs = [];

    const order = {
      id: "co-1",
      orderNumber: "CAB-1",
      userId: "user-1",
      manufacturerId: "mfg-1",
      depositAmount: 5000,
      depositStatus: "CONFIRMED",
      status: "DELIVERED",
      cancelledFromStatus: null,
    };

    prisma = {
      cabinOrder: {
        findUnique: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockImplementation(({ data }) => ({ ...order, ...data })),
      },
      commissionRecord: {
        findFirst: jest.fn().mockResolvedValue({
          id: "cr-1",
          status: "ACCRUED",
          margin: 500,
          traderId: "mfg-1",
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      commissionLedgerEntry: {
        findFirst: jest.fn().mockResolvedValue({ balanceAfter: 500 }),
        create: jest.fn(),
      },
      traderProfile: {
        update: jest.fn(),
        findUnique: jest.fn().mockResolvedValue({ userId: "mfg-user-1" }),
      },
      depositTransaction: {
        create: jest.fn().mockImplementation(({ data }) => {
          const tx = { id: `dt-${Math.random()}`, ...data };
          createdDepositTxs.push(tx);
          return Promise.resolve(tx);
        }),
        findFirst: jest.fn().mockResolvedValue({ reference: 'ref-1' }),
      },
      notification: { create: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };

    const commissionService = { checkCreditLimit: jest.fn() } as any;
    const traderLedgerService = { updateLedgerForPeriod: jest.fn() } as any;

    // Chain start is fire-and-forget after the money is confirmed; these tests are
    // about the escrow transactions, so a no-op stands in for it.
    const assignmentService = { startChain: jest.fn() } as any;

    service = new DepositEscrowService(
      prisma,
      commissionService,
      traderLedgerService,
      assignmentService,
      { resolveReceiptForAttach: jest.fn(), markAttached: jest.fn() } as any,
    );
  });

  it("HIGH: settleDeposit is idempotent — retry returns without duplicate transactions", async () => {
    await service.settleDeposit("co-1", "admin-1", "ref-1");

    // Simulate retry with the same order now settled.
    prisma.cabinOrder.findUnique.mockResolvedValue({
      id: "co-1",
      depositStatus: "SETTLED",
      status: "DELIVERED",
      depositAmount: 5000,
      manufacturerId: "mfg-1",
      orderNumber: "CAB-1",
    });

    const res = await service.settleDeposit("co-1", "admin-1", "ref-1");
    expect(res.depositStatus).toBe("SETTLED");
    expect(createdDepositTxs.filter((tx) => tx.type === "SETTLED").length).toBe(1);
    expect(prisma.commissionRecord.update).toHaveBeenCalledTimes(1);
  });

  it("HIGH: refundDeposit is idempotent — retry does not create duplicate DepositTransactions", async () => {
    prisma.cabinOrder.findUnique.mockResolvedValue({
      id: "co-1",
      depositStatus: "CONFIRMED",
      status: "CANCELLED",
      cancelledFromStatus: "PENDING",
      depositAmount: 5000,
      orderNumber: "CAB-1",
      userId: "user-1",
      manufacturerId: "mfg-1",
    });

    await service.refundDeposit("co-1", "admin-1", "ref-1");

    // After first refund the real DB row is REFUNDED; our mock still returns CONFIRMED
    // from the outer requireCancelledWithEscrow, but the transaction re-reads and sees
    // REFUNDED, so it returns without creating a second tx.
    prisma.cabinOrder.findUnique
      .mockResolvedValueOnce({
        id: "co-1",
        depositStatus: "CONFIRMED",
        status: "CANCELLED",
        cancelledFromStatus: "PENDING",
        depositAmount: 5000,
        orderNumber: "CAB-1",
        userId: "user-1",
        manufacturerId: "mfg-1",
      })
      .mockResolvedValueOnce({
        id: "co-1",
        depositStatus: "REFUNDED",
        status: "CANCELLED",
        cancelledFromStatus: "PENDING",
        depositAmount: 5000,
        orderNumber: "CAB-1",
        userId: "user-1",
        manufacturerId: "mfg-1",
      });

    await service.refundDeposit("co-1", "admin-1", "ref-1");

    expect(createdDepositTxs.filter((tx) => tx.type === "REFUNDED").length).toBe(1);
  });

  it("HIGH: forfeitDeposit is idempotent — retry does not create duplicate DepositTransactions", async () => {
    prisma.cabinOrder.findUnique.mockResolvedValue({
      id: "co-1",
      depositStatus: "CONFIRMED",
      status: "CANCELLED",
      cancelledFromStatus: "CONFIRMED",
      cancellationOutcome: "FORFEIT",
      depositAmount: 5000,
      orderNumber: "CAB-1",
      userId: "user-1",
      manufacturerId: "mfg-1",
    });

    await service.forfeitDeposit("co-1", "admin-1", "ref-1");

    prisma.cabinOrder.findUnique
      .mockResolvedValueOnce({
        id: "co-1",
        depositStatus: "CONFIRMED",
        status: "CANCELLED",
        cancelledFromStatus: "CONFIRMED",
        cancellationOutcome: "FORFEIT",
        depositAmount: 5000,
        orderNumber: "CAB-1",
        userId: "user-1",
        manufacturerId: "mfg-1",
      })
      .mockResolvedValueOnce({
        id: "co-1",
        depositStatus: "FORFEITED",
        status: "CANCELLED",
        cancelledFromStatus: "CONFIRMED",
        cancellationOutcome: "FORFEIT",
        depositAmount: 5000,
        orderNumber: "CAB-1",
        userId: "user-1",
        manufacturerId: "mfg-1",
      });

    await service.forfeitDeposit("co-1", "admin-1", "ref-1");

    expect(createdDepositTxs.filter((tx) => tx.type === "FORFEITED").length).toBe(1);
  });
});
