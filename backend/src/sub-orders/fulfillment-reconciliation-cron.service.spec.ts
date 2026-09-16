import { Test, TestingModule } from "@nestjs/testing";
import { FulfillmentReconciliationCronService } from "./fulfillment-reconciliation-cron.service";
import { SubOrdersService } from "./sub-orders.service";
import { CronLockService } from "../common/cron-lock.service";
import { PrismaService } from "../prisma/prisma.service";
import { createMockPrisma, MockPrisma } from "../../test/helpers/prisma.mock";

describe("FulfillmentReconciliationCronService", () => {
  let service: FulfillmentReconciliationCronService;
  let prisma: MockPrisma;
  let subOrders: { createSubOrdersForOrder: jest.Mock; assignParkedSubOrders: jest.Mock };

  beforeEach(async () => {
    prisma = createMockPrisma(["order"]);
    prisma.order.findMany.mockResolvedValue([]);
    subOrders = {
      createSubOrdersForOrder: jest.fn(),
      assignParkedSubOrders: jest.fn().mockResolvedValue({ found: 0, assigned: 0 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FulfillmentReconciliationCronService,
        { provide: PrismaService, useValue: prisma },
        { provide: SubOrdersService, useValue: subOrders },
        { provide: CronLockService, useValue: { withLock: (_name: string, _ttl: number, fn: () => any) => fn() } },
      ],
    }).compile();
    service = module.get(FulfillmentReconciliationCronService);
  });

  it("creates sub-orders for stalled orders that have none", async () => {
    prisma.order.findMany.mockResolvedValue([
      { id: "o-1", orderNumber: "ORD-1" },
      { id: "o-2", orderNumber: "ORD-2" },
    ]);

    const res = await service.reconcileMissingSubOrders();

    expect(subOrders.createSubOrdersForOrder).toHaveBeenCalledWith("o-1");
    expect(subOrders.createSubOrdersForOrder).toHaveBeenCalledWith("o-2");
    expect(res).toEqual({ found: 2, recovered: 2, failed: 0, parked: { found: 0, assigned: 0 } });
  });

  it("excludes deposit-held orders (fulfillment not yet released)", async () => {
    await service.reconcileMissingSubOrders();

    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: ["PENDING", "CONFIRMED"] },
          subOrders: { none: {} },
          createdAt: { lt: expect.any(Date) },
          depositStatus: { in: ["NOT_REQUIRED", "CONFIRMED", "WAIVED"] },
        }),
      }),
    );
  });

  it("a failing order is counted and does not stop the sweep", async () => {
    prisma.order.findMany.mockResolvedValue([
      { id: "o-bad", orderNumber: "ORD-B" },
      { id: "o-ok", orderNumber: "ORD-O" },
    ]);
    subOrders.createSubOrdersForOrder
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(undefined);

    const res = await service.reconcileMissingSubOrders();
    expect(res).toEqual({ found: 2, recovered: 1, failed: 1, parked: { found: 0, assigned: 0 } });
  });

  // Sub-orders that exist but never got a trader were never retried before.
  it("also retries sub-orders still waiting for a trader", async () => {
    subOrders.assignParkedSubOrders.mockResolvedValue({ found: 3, assigned: 2 });

    const res = await service.reconcileMissingSubOrders();

    expect(subOrders.assignParkedSubOrders).toHaveBeenCalled();
    expect(res.parked).toEqual({ found: 3, assigned: 2 });
  });
});
