import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";

/**
 * PATCH :id/deposit is the money-releasing endpoint: CONFIRM/WAIVE release
 * fulfillment (and can mark an order PAID). An unrecognized `action` must
 * never fall through to a default that confirms — that turns a client typo
 * into a silent payment release.
 */
describe("OrdersController.settleDeposit", () => {
  let controller: OrdersController;

  const mockOrdersService = {
    settleDeposit: jest.fn(),
  };

  const adminUser = { id: "admin-1", role: "ADMIN" };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [{ provide: OrdersService, useValue: mockOrdersService }],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
    jest.clearAllMocks();
    mockOrdersService.settleDeposit.mockResolvedValue({ message: "ok" });
  });

  it("rejects an unrecognized action instead of defaulting to CONFIRM", async () => {
    await expect(
      controller.settleDeposit(
        "order-1",
        { action: "REJECTED" as any },
        adminUser
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockOrdersService.settleDeposit).not.toHaveBeenCalled();
  });

  it("rejects a missing action instead of defaulting to CONFIRM", async () => {
    await expect(
      controller.settleDeposit("order-1", {} as any, adminUser)
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockOrdersService.settleDeposit).not.toHaveBeenCalled();
  });

  it("still confirms on an explicit CONFIRM action (e2e compatibility)", async () => {
    await controller.settleDeposit(
      "order-1",
      { action: "CONFIRM" },
      adminUser
    );

    expect(mockOrdersService.settleDeposit).toHaveBeenCalledWith(
      "order-1",
      "admin-1",
      "CONFIRM",
      undefined
    );
  });

  it("lets finance staff settle a payment", async () => {
    mockOrdersService.settleDeposit.mockResolvedValue({ ok: true });
    await controller.settleDeposit(
      "order-1",
      { action: "CONFIRM" },
      { id: "fin-1", role: "FINANCE" }
    );
    expect(mockOrdersService.settleDeposit).toHaveBeenCalledWith(
      "order-1",
      "fin-1",
      "CONFIRM",
      undefined
    );
  });

  it("still blocks non-admins before checking the action", async () => {
    await expect(
      controller.settleDeposit(
        "order-1",
        { action: "CONFIRM" },
        { id: "user-1", role: "CUSTOMER" }
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
