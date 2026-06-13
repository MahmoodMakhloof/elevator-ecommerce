import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { AdminCustomersService } from "./admin-customers.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";

/**
 * Admin visibility + control over customer trust (fake-order protection).
 * Admins can list flagged customers, inspect a customer's failed-delivery
 * history, and lift an auto-block (which resets the counter to NORMAL).
 */
describe("AdminCustomersService", () => {
  let service: AdminCustomersService;

  const mockPrisma: any = {
    user: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    subOrder: { findMany: jest.fn().mockResolvedValue([]) },
    order: { count: jest.fn().mockResolvedValue(0) },
  };
  const mockNotifications = { create: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminCustomersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get<AdminCustomersService>(AdminCustomersService);
    jest.clearAllMocks();
    mockPrisma.subOrder.findMany.mockResolvedValue([]);
    mockPrisma.order.count.mockResolvedValue(0);
  });

  it("lists only WARNING/BLOCKED customers", async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      { id: "u1", name: "A", trustStatus: "BLOCKED", failedDeliveries: 3 },
    ]);

    const result = await service.findFlagged();

    const where = mockPrisma.user.findMany.mock.calls[0][0].where;
    expect(where.trustStatus.in).toEqual(
      expect.arrayContaining(["WARNING", "BLOCKED"])
    );
    expect(result).toHaveLength(1);
  });

  it("returns a customer's trust profile with failed-delivery history", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      name: "A",
      email: "a@x.com",
      trustStatus: "WARNING",
      failedDeliveries: 2,
      blockedAt: null,
    });
    mockPrisma.subOrder.findMany.mockResolvedValue([
      {
        id: "so1",
        status: "DELIVERY_FAILED",
        deliveryFailureReason: { reason: "CLIENT_REFUSED", customerFault: true },
        order: { orderNumber: "ORD-1" },
      },
    ]);

    const profile = await service.getTrustProfile("u1");

    expect(profile.trustStatus).toBe("WARNING");
    expect(profile.failedDeliveries).toBe(2);
    expect(profile.history).toHaveLength(1);
    expect(profile.history[0].reason).toBe("CLIENT_REFUSED");
  });

  it("throws NotFound for an unknown customer profile", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(service.getTrustProfile("nope")).rejects.toBeInstanceOf(
      NotFoundException
    );
  });

  it("unblocks a customer: resets counter to NORMAL and clears blockedAt", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      name: "A",
      trustStatus: "BLOCKED",
      failedDeliveries: 3,
    });
    mockPrisma.user.update.mockResolvedValue({
      id: "u1",
      name: "A",
      email: "a@x.com",
      trustStatus: "NORMAL",
      failedDeliveries: 0,
      blockedAt: null,
    });

    const result = await service.unblock("u1", "admin-1");

    const data = mockPrisma.user.update.mock.calls[0][0].data;
    expect(data.failedDeliveries).toBe(0);
    expect(data.trustStatus).toBe("NORMAL");
    expect(data.blockedAt).toBeNull();
    expect(result.trustStatus).toBe("NORMAL");
    // customer is told their account is active again
    expect(mockNotifications.create).toHaveBeenCalled();
  });

  it("throws NotFound when unblocking an unknown customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(service.unblock("nope", "admin-1")).rejects.toBeInstanceOf(
      NotFoundException
    );
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});
