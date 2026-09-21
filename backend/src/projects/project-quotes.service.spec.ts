import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { ProjectQuotesService } from "./project-quotes.service";

/** Minimal Prisma double: only the calls the service makes. */
const makePrisma = (overrides: any = {}) => ({
  project: { findUnique: jest.fn(), update: jest.fn() },
  supplierOffer: { findFirst: jest.fn() },
  projectQuote: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
  systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
  projectOrder: { count: jest.fn().mockResolvedValue(0) },
  $transaction: jest.fn(async (fn: any) => fn(prismaRef)),
  ...overrides,
});
let prismaRef: any;

const CONFIRMED_PROJECT = {
  id: "p-1",
  status: "PENDING_QUOTES",
  bomConfirmedAt: new Date("2026-09-20T00:00:00Z"),
};
const OFFER = { id: "o-1", projectId: "p-1", supplierTotalPrice: 100000, totalPrice: 115000, deliveryEstimateDays: 10 };

describe("ProjectQuotesService.publish", () => {
  let service: ProjectQuotesService;
  let prisma: any;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    prisma.project.findUnique.mockResolvedValue(CONFIRMED_PROJECT);
    prisma.supplierOffer.findFirst.mockResolvedValue(OFFER);
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    prisma.projectQuote.create.mockImplementation(({ data }: any) => ({ id: "q-1", ...data }));
    service = new ProjectQuotesService(prisma);
  });

  it("publishes a quote above the margin floor", async () => {
    const quote = await service.publish("p-1", "admin-1", {
      offerId: "o-1",
      customerPrice: 120000,
      deliveryDays: 12,
    });
    expect(quote.customerPrice).toBe(120000);
    expect(quote.supplierCost).toBe(100000);
    expect(prisma.project.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "QUOTED" }) }),
    );
  });

  it("refuses a price below the supplier cost", async () => {
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 99999, deliveryDays: 12 }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses a price below the margin floor without confirmation", async () => {
    // floor defaults to 10% → 100000 cost needs >= 110000
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 105000, deliveryDays: 12 }),
    ).rejects.toThrow(/الهامش/);
  });

  it("allows a below-floor price when explicitly confirmed", async () => {
    const quote = await service.publish("p-1", "admin-1", {
      offerId: "o-1",
      customerPrice: 105000,
      deliveryDays: 12,
      confirmLowMargin: true,
    });
    expect(quote.customerPrice).toBe(105000);
  });

  it("reads the margin floor from SystemSetting when present", async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({ key: "project_quote_min_margin_percent", value: "25" });
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(/الهامش/);
  });

  it("refuses when the BOM is not confirmed", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, bomConfirmedAt: null });
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses once the project has been awarded", async () => {
    prisma.projectOrder.count.mockResolvedValue(1);
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(ConflictException);
  });

  it("refuses an offer belonging to another project", async () => {
    prisma.supplierOffer.findFirst.mockResolvedValue(null);
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-other", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(NotFoundException);
  });

  it("supersedes the previous published quote", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue({ id: "q-old", status: "PUBLISHED" });
    await service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 });
    expect(prisma.projectQuote.updateMany).toHaveBeenCalledWith({
      where: { projectId: "p-1", status: "PUBLISHED" },
      data: { status: "SUPERSEDED" },
    });
  });
});
