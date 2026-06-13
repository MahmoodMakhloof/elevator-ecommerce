import { NotFoundException } from "@nestjs/common";
import { UsersService } from "./users.service";

describe("UsersService.unblockOrdering", () => {
  const prismaMock: any = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const service = new UsersService(prismaMock as any, {} as any);

  beforeEach(() => jest.clearAllMocks());

  it("404s for an unknown user", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    await expect(service.unblockOrdering("ghost")).rejects.toBeInstanceOf(
      NotFoundException
    );
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("resets the counter and lifts the block, returning safe fields only", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1" });
    prismaMock.user.update.mockResolvedValue({
      id: "u1",
      failedDeliveries: 0,
      orderingBlockedAt: null,
    });

    const result = await service.unblockOrdering("u1");

    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u1" },
        data: { failedDeliveries: 0, orderingBlockedAt: null },
      })
    );
    expect(result.failedDeliveries).toBe(0);
    expect(result.orderingBlockedAt).toBeNull();
  });
});
