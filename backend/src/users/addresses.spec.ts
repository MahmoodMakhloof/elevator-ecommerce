import { UsersService } from "./users.service";
import { NotFoundException } from "@nestjs/common";
describe("Saved addresses ownership", () => {
  const prisma = {
    address: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const service = new UsersService(prisma as any, {} as any);
  beforeEach(() => jest.clearAllMocks());
  it("lists only the current account addresses", async () => {
    await service.getAddresses("customer");
    expect(prisma.address.findMany.mock.calls[0][0].where).toEqual({
      userId: "customer",
    });
  });
  it("cannot delete another account address", async () => {
    prisma.address.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      service.deleteAddress("customer", "foreign"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.address.deleteMany).toHaveBeenCalledWith({
      where: { id: "foreign", userId: "customer" },
    });
  });
  it("clears defaults only for the same user in the save transaction", async () => {
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    await service.saveAddress("customer", {
      label: "Home",
      street: "Street",
      city: "Cairo",
      governorate: "Cairo",
      isDefault: true,
    });
    expect(prisma.address.updateMany).toHaveBeenCalledWith({
      where: { userId: "customer" },
      data: { isDefault: false },
    });
    expect(prisma.address.create.mock.calls[0][0].data.userId).toBe("customer");
  });
});
