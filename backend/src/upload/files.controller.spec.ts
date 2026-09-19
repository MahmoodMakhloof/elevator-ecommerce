import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { FilesController } from "./files.controller";
import { PrismaService } from "../prisma/prisma.service";
import { createMockPrisma, MockPrisma } from "../../test/helpers/prisma.mock";

describe("FilesController", () => {
  let controller: FilesController;
  let prisma: MockPrisma;
  const res = () =>
    ({ setHeader: jest.fn(), sendFile: jest.fn() }) as any;

  beforeEach(async () => {
    prisma = createMockPrisma(["walletTopup", "cabinOrder", "order"]);
    prisma.walletTopup.findFirst.mockResolvedValue(null);
    prisma.cabinOrder.findFirst.mockResolvedValue(null);
    prisma.order.findFirst.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [FilesController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    controller = module.get(FilesController);
  });

  const FILE = "1752900000000-a1b2c3d4e5f6.jpg";

  it("rejects filenames outside the generated pattern (no traversal)", async () => {
    for (const bad of ["../../etc/passwd", "x.jpg.html", "a b.jpg", "..%2Fsecret.png"]) {
      await expect(
        controller.getReceipt(bad, { id: "u1", role: "CUSTOMER" }, res()),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  /**
   * A large marketplace order held for a deposit asks the buyer to upload a
   * bank-transfer receipt (Order.paymentReceiptUrl), but the ownership check
   * only knew about wallet top-ups and cabin orders — so the customer who had
   * just uploaded it got a 404 opening their own receipt back.
   */
  it("authorizes the buyer of a marketplace order receipt (404 only because the file is absent on disk)", async () => {
    prisma.order.findFirst.mockResolvedValue({ id: "order-1" });

    // Getting as far as the filesystem is the assertion: ownership passed.
    await expect(
      controller.getReceipt(FILE, { id: "u1", role: "CUSTOMER" }, res()),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          paymentReceiptUrl: { endsWith: `/${FILE}` },
          userId: "u1",
        }),
      }),
    );
  });

  it("does not serve another customer's order receipt", async () => {
    prisma.order.findFirst.mockResolvedValue(null);

    await expect(
      controller.getReceipt(FILE, { id: "someone-else", role: "CUSTOMER" }, res()),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("404s for a customer with no matching topup or cabin order", async () => {
    await expect(
      controller.getReceipt(FILE, { id: "u1", role: "CUSTOMER" }, res()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.walletTopup.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          proofImageUrl: { endsWith: `/${FILE}` },
          wallet: { userId: "u1" },
        }),
      }),
    );
  });

  it("allows the owner of a matching wallet top-up (404 only because file is absent on disk)", async () => {
    prisma.walletTopup.findFirst.mockResolvedValue({ id: "t1" });
    // Ownership passes; the spec environment has no file on disk, so the
    // controller reaches the filesystem check and 404s there instead.
    await expect(
      controller.getReceipt(FILE, { id: "u1", role: "CUSTOMER" }, res()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.walletTopup.findFirst).toHaveBeenCalled();
  });

  it("skips ownership lookups entirely for finance/admin", async () => {
    await expect(
      controller.getReceipt(FILE, { id: "staff", role: "FINANCE" }, res()),
    ).rejects.toBeInstanceOf(NotFoundException); // file absent on disk
    expect(prisma.walletTopup.findFirst).not.toHaveBeenCalled();
    expect(prisma.cabinOrder.findFirst).not.toHaveBeenCalled();
  });
});
