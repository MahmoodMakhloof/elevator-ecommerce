import { CabinOrdersService } from "./cabin-orders.service";

/**
 * A cabin order with no deposit must still reach a manufacturer.
 *
 * The assignment chain is started only by DepositEscrowService, on confirm or
 * waive. An order created while cabin_deposit_percent is 0 gets
 * depositStatus NOT_REQUIRED and no escrow event ever follows — so it sat at
 * PENDING / NOT_STARTED forever, with nobody offered the job and no alert.
 * The default is 0.4 so this is latent, but the percent is an admin-editable
 * SystemSetting, and one edit would silently break every subsequent order.
 */
describe("CabinOrdersService — orders that need no deposit", () => {
  let service: CabinOrdersService;
  let prisma: any;
  let assignment: { startChain: jest.Mock };

  const design = {
    id: "design-1",
    userId: "customer-1",
    status: "DRAFT",
    widthMm: 1000,
    depthMm: 1200,
    heightMm: 2200,
    doorPlacements: [],
    selections: [],
  };

  const buildOrder = (overrides: Record<string, any> = {}) => ({
    id: "cab-1",
    orderNumber: "CAB-1",
    userId: "customer-1",
    total: 50000,
    currency: "EGP",
    depositStatus: "NOT_REQUIRED",
    ...overrides,
  });

  const build = async (depositPercent: number) => {
    const created = buildOrder({
      depositStatus: depositPercent > 0 ? "PENDING" : "NOT_REQUIRED",
    });

    prisma = {
      cabinDesign: {
        findUnique: jest.fn().mockResolvedValue(design),
        update: jest.fn().mockResolvedValue({}),
      },
      cabinOrder: { create: jest.fn().mockResolvedValue(created) },
      systemSetting: {
        findUnique: jest.fn().mockResolvedValue({
          key: "cabin_deposit_percent",
          value: String(depositPercent),
        }),
      },
      notification: { create: jest.fn() },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    assignment = { startChain: jest.fn().mockResolvedValue(undefined) };

    service = new CabinOrdersService(
      prisma,
      {
        quote: jest.fn().mockResolvedValue({
          total: 50000,
          currency: "EGP",
          commissionRate: 4,
          chain: [],
          dimensions: {},
          lines: [],
          baseAmount: 40000,
          estimatedLeadTimeDays: 21,
          hasFallback: false,
        }),
      } as any,
      {} as any,
      assignment as any,
    );
    return created;
  };

  it("offers the job immediately when no deposit is required", async () => {
    await build(0);

    await service.createFromDesign("customer-1", "design-1", {} as any);

    expect(assignment.startChain).toHaveBeenCalledWith("cab-1");
  });

  it("waits for the escrow when a deposit IS required", async () => {
    await build(0.4);

    await service.createFromDesign("customer-1", "design-1", {} as any);

    // DepositEscrowService starts the chain once the money is verified.
    expect(assignment.startChain).not.toHaveBeenCalled();
  });

  it("does not fail the order if the chain cannot start", async () => {
    await build(0);
    assignment.startChain.mockRejectedValue(new Error("no manufacturers"));

    await expect(
      service.createFromDesign("customer-1", "design-1", {} as any),
    ).resolves.toMatchObject({ id: "cab-1" });
  });
});
