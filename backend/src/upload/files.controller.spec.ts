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
    prisma = createMockPrisma(["walletTopup", "cabinOrder", "order", "serviceRequest", "uploadedAsset", "maintenanceInvoice"]);
    // No asset row: a receipt uploaded before upload tracking (the legacy path).
    prisma.uploadedAsset.findUnique.mockResolvedValue(null);
    prisma.maintenanceInvoice.findFirst.mockResolvedValue(null);
    prisma.walletTopup.findFirst.mockResolvedValue(null);
    prisma.cabinOrder.findFirst.mockResolvedValue(null);
    prisma.order.findFirst.mockResolvedValue(null);
    prisma.serviceRequest.findMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [FilesController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    controller = module.get(FilesController);
  });

  const FILE = "1752900000000-a1b2c3d4e5f6.jpg";
  const PATH = `/api/v1/files/receipts/${FILE}`;
  const URL_ = `https://api.montralift.com${PATH}`;
  const mayView = (user: { id: string; role: string }) =>
    (controller as any).mayViewReceipt(FILE, user) as Promise<boolean>;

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
    prisma.order.findFirst.mockResolvedValue({ paymentReceiptUrl: URL_ });

    // Getting as far as the filesystem is the assertion: ownership passed.
    await expect(
      controller.getReceipt(FILE, { id: "u1", role: "CUSTOMER" }, res()),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          paymentReceiptUrl: { endsWith: PATH },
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
          proofImageUrl: { endsWith: PATH },
          wallet: { userId: "u1" },
        }),
      }),
    );
  });

  it("allows the owner of a matching wallet top-up (404 only because file is absent on disk)", async () => {
    prisma.walletTopup.findFirst.mockResolvedValue({ proofImageUrl: URL_ });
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

  it("authorizes the customer's own service-request inspection receipt", async () => {
    prisma.serviceRequest.findMany.mockResolvedValue([{ receiptUrl: URL_, depositReceiptUrl: null }]);
    await expect(mayView({ id: "u1", role: "CUSTOMER" })).resolves.toBe(true);
    expect(prisma.serviceRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ customerId: "u1" }),
      }),
    );
  });

  it("authorizes the customer's own service-request deposit receipt", async () => {
    prisma.serviceRequest.findMany.mockResolvedValue([{ receiptUrl: null, depositReceiptUrl: PATH }]);
    await expect(mayView({ id: "u1", role: "CUSTOMER" })).resolves.toBe(true);
  });

  it("does not accept a stored URL that only ends with the same filename", async () => {
    // e.g. an external URL or a public /uploads path with the same name.
    prisma.walletTopup.findFirst.mockResolvedValue({
      proofImageUrl: `https://evil.example/x/api/v1/files/receipts/${FILE}`,
    });
    prisma.cabinOrder.findFirst.mockResolvedValue({ depositReceiptUrl: `/uploads/${FILE}` });
    await expect(mayView({ id: "u1", role: "CUSTOMER" })).resolves.toBe(false);
  });

  it("denies when nothing of the caller's references the receipt", async () => {
    await expect(mayView({ id: "u1", role: "CUSTOMER" })).resolves.toBe(false);
  });

  describe("tracked uploads (UploadedAsset)", () => {
    it("lets the uploader view their own receipt, attached or not", async () => {
      prisma.uploadedAsset.findUnique.mockResolvedValue({ kind: "RECEIPT", uploaderId: "u1", deletedAt: null });
      expect(await mayView({ id: "u1", role: "CUSTOMER" })).toBe(true);
    });

    it("never lets another customer in, even through a record that references the file", async () => {
      prisma.uploadedAsset.findUnique.mockResolvedValue({ kind: "RECEIPT", uploaderId: "u1", deletedAt: null });
      // Someone attached the name to their own top-up: the association no
      // longer grants access to a tracked file.
      prisma.walletTopup.findFirst.mockResolvedValue({ proofImageUrl: URL_ });
      expect(await mayView({ id: "attacker", role: "CUSTOMER" })).toBe(false);
      expect(prisma.walletTopup.findFirst).not.toHaveBeenCalled();
    });

    it("hides a swept (deleted) receipt", async () => {
      prisma.uploadedAsset.findUnique.mockResolvedValue({ kind: "RECEIPT", uploaderId: "u1", deletedAt: new Date() });
      expect(await mayView({ id: "u1", role: "CUSTOMER" })).toBe(false);
    });

    it("finance and admin can view any receipt", async () => {
      expect(await mayView({ id: "f1", role: "FINANCE" })).toBe(true);
      expect(await mayView({ id: "a1", role: "ADMIN" })).toBe(true);
    });
  });

  describe("maintenance invoice receipts (legacy, no asset row)", () => {
    it("the contract's customer can view their invoice receipt", async () => {
      prisma.maintenanceInvoice.findFirst.mockResolvedValue({ receiptUrl: URL_ });
      expect(await mayView({ id: "u1", role: "CUSTOMER" })).toBe(true);
      expect(prisma.maintenanceInvoice.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { receiptUrl: { endsWith: PATH }, subscription: { customerId: "u1" } },
        }),
      );
    });

    it("another customer cannot", async () => {
      // The ownership filter is in the query, so a stranger matches nothing.
      expect(await mayView({ id: "u2", role: "CUSTOMER" })).toBe(false);
    });
  });
});
