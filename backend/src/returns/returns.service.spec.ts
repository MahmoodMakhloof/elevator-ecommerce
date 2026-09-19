import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { ReturnsService } from "./returns.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { WalletService } from "../wallet/wallet.service";

/**
 * Regression tests for the returns ownership check (BUG-07). A logged-in user
 * must not be able to read another customer's returns by supplying a different
 * orderId (IDOR).
 */
describe("ReturnsService.getReturnsByOrder", () => {
  let service: ReturnsService;

  const mockPrisma = {
    order: { findUnique: jest.fn() },
    returnRequest: { findMany: jest.fn().mockResolvedValue([]) },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReturnsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: OrdersService, useValue: {} },
        { provide: CommissionService, useValue: { reverseCommissionForReturn: jest.fn() } },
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

    service = module.get<ReturnsService>(ReturnsService);
    jest.clearAllMocks();
    mockPrisma.returnRequest.findMany.mockResolvedValue([]);
  });

  it("rejects a non-owner customer requesting another order's returns", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ userId: "owner-1" });

    await expect(
      service.getReturnsByOrder("order-1", "attacker-2", "CUSTOMER")
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(mockPrisma.returnRequest.findMany).not.toHaveBeenCalled();
  });

  it("rejects when the order does not exist", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(null);

    await expect(
      service.getReturnsByOrder("missing", "user-1", "CUSTOMER")
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("allows the owning customer to read their order's returns", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ userId: "user-1" });

    await expect(
      service.getReturnsByOrder("order-1", "user-1", "CUSTOMER")
    ).resolves.toBeDefined();

    expect(mockPrisma.returnRequest.findMany).toHaveBeenCalled();
  });

  it("allows an ADMIN to read any order's returns without an ownership lookup", async () => {
    await expect(
      service.getReturnsByOrder("order-1", "admin-1", "ADMIN")
    ).resolves.toBeDefined();

    expect(mockPrisma.order.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.returnRequest.findMany).toHaveBeenCalled();
  });
});
