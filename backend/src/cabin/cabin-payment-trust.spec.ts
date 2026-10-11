import { Test, TestingModule } from "@nestjs/testing";
import { CabinOrdersService } from "./cabin-orders.service";
import { CabinAssignmentService } from "./cabin-assignment.service";
import { PrismaService } from "../prisma/prisma.service";
import { CabinMarketPricingService } from "./cabin-market-pricing.service";
import { CommissionService } from "../commissions/commission.service";
import { UploadedAssetService } from "../upload/uploaded-asset.service";

/**
 * Who gets to say the customer paid.
 *
 * Marking a cabin order DELIVERED flipped paymentStatus to PAID. The factory
 * makes that call themselves, and the remaining balance is collected by them
 * in cash — the platform never sees it. So the flag asserted a payment nobody
 * had verified, on the word of the party being paid.
 *
 * It is not load-bearing for money: escrow settlement gates on
 * `status === 'DELIVERED'`, never on paymentStatus. So the honest fix is to
 * stop claiming it at delivery and let the admin's post-delivery settlement —
 * the point at which the platform actually reconciles the deposit — be what
 * records it.
 */
describe("CabinOrdersService payment trust", () => {
  let service: CabinOrdersService;
  let prisma: any;

  const order = {
    id: "cab-1",
    orderNumber: "CAB-1",
    userId: "customer-1",
    manufacturerId: "mfr-1",
    status: "SHIPPED",
    paymentStatus: "PENDING",
    depositStatus: "CONFIRMED",
    total: 50000,
    depositAmount: 10000,
    depositPercent: 20,
    manufacturerPrice: 45000,
    currency: "EGP",
  };

  beforeEach(async () => {
    prisma = {
      cabinOrder: {
        findUnique: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockImplementation(({ data }: any) =>
          Promise.resolve({ ...order, ...data }),
        ),
      },
      notification: { create: jest.fn() },
      $queryRaw: jest.fn(),
    };
    prisma.$transaction = jest.fn(async (fn: any) => fn(prisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: 'asset-1' }, url })), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        CabinOrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: CabinMarketPricingService, useValue: {} },
        { provide: CommissionService, useValue: { accrueCabinOrderCommission: jest.fn() } },
        { provide: CabinAssignmentService, useValue: { startChain: jest.fn() } },
      ],
    }).compile();

    service = module.get(CabinOrdersService);
  });

  it("does not claim the customer paid just because the factory shipped it", async () => {
    await service.updateStatus("mfr-1", "cab-1", "DELIVERED" as any);

    const data = prisma.cabinOrder.update.mock.calls[0][0].data;
    expect(data.deliveredAt).toBeInstanceOf(Date);
    expect(data.paymentStatus).toBeUndefined();
  });

  it("still records the delivery itself", async () => {
    const result = await service.updateStatus("mfr-1", "cab-1", "DELIVERED" as any);

    expect(result.status).toBe("DELIVERED");
  });
});
