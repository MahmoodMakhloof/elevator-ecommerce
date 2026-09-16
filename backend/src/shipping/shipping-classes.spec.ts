import { ShippingCostService } from "./shipping-cost.service";
import { BadRequestException } from "@nestjs/common";
describe("Shipping classes", () => {
  const prisma = { systemSetting: { findUnique: jest.fn() }, subOrder: { findUnique: jest.fn() } };
  const service = new ShippingCostService(prisma as any, {} as any);
  beforeEach(() => {
    prisma.systemSetting.findUnique.mockResolvedValue(null);
    jest
      .spyOn(service, "calculateShippingCost")
      .mockResolvedValue({
        cost: 20,
        breakdown: {
          baseCost: 20,
          distanceCost: 0,
          volumeCost: 0,
          weightCost: 0,
          distanceKm: 500,
          totalVolume: 0,
          totalWeight: 1,
        },
      });
  });
  afterEach(() => jest.restoreAllMocks());
  const dto = {
    items: [{ itemId: "i", quantity: 1 }],
    destinationSectionId: "cairo",
  };
  it.each([
    ["SMALL", 150],
    ["MEDIUM", 750],
    ["LARGE", 2250],
    ["VERY_LARGE", 4250],
  ])("prices %s within the configured band", async (shippingClass, cost) => {
    expect(
      (await service.calculateClassShippingCost(dto, shippingClass as string))
        .cost,
    ).toBe(cost);
  });
  it("uses destination overrides", async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ governorates: { cairo: { SMALL: [200, 400] } } }),
    });
    expect((await service.calculateClassShippingCost(dto, "SMALL")).cost).toBe(
      300,
    );
  });
  it("rejects a made-up class or negative rate", async () => {
    await expect(
      service.calculateClassShippingCost(dto, "FAKE"),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.systemSetting.findUnique.mockResolvedValue({
      value: JSON.stringify({ defaults: { SMALL: [-1, 100] } }),
    });
    await expect(
      service.calculateClassShippingCost(dto, "SMALL"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it("keeps a finalized delivery charge when settings change", async () => {
    prisma.subOrder.findUnique.mockResolvedValue({ status: "SHIPPED", shippingClass: "LARGE", shippingCost: 1800 });
    expect(await service.calculateSubOrderShippingCost("sub")).toBe(1800);
    expect(service.calculateShippingCost).not.toHaveBeenCalled();
  });
  it("excludes cancelled deliveries from shipping charges", async () => {
    prisma.subOrder.findUnique.mockResolvedValue({ status: "CANCELLED", shippingClass: "LARGE", shippingCost: 1800 });
    expect(await service.calculateSubOrderShippingCost("sub")).toBe(0);
  });
  it.each(["null", "[]", "5"])("rejects malformed settings %s with a validation error", async (value) => {
    prisma.systemSetting.findUnique.mockResolvedValue({ value });
    await expect(service.calculateClassShippingCost(dto)).rejects.toBeInstanceOf(BadRequestException);
  });

});
