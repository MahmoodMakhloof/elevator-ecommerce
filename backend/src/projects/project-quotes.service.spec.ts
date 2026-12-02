import { __setManagedAwardingRetiredForTests } from "./managed-awarding";
// Montra-managed awarding is retired (managed-awarding.ts, 410 in production);
// this spec keeps the legacy flow documented with the switch re-enabled.
__setManagedAwardingRetiredForTests(false);
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { ProjectQuotesService } from "./project-quotes.service";
import { onNotificationCreated } from "../notifications/notification-events";

/** Minimal Prisma double: only the calls the service makes. */
const makePrisma = (overrides: any = {}) => ({
  project: { findUnique: jest.fn(), update: jest.fn() },
  supplierOffer: { findFirst: jest.fn() },
  projectQuote: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn(), update: jest.fn() },
  systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
  projectOrder: { count: jest.fn().mockResolvedValue(0) },
  notification: { create: jest.fn(async ({ data }: any) => ({ id: "n-1", ...data })) },
  $queryRaw: jest.fn().mockResolvedValue(undefined),
  $transaction: jest.fn(async (fn: any) => fn(prismaRef)),
  ...overrides,
});
let prismaRef: any;

const CONFIRMED_PROJECT = {
  id: "p-1",
  installerId: "cust-1",
  name: "برج النيل",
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

  it("carries a machine-readable code + floor/margin on the low-margin refusal, not just the Arabic sentence", async () => {
    const error: BadRequestException = await service
      .publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 105000, deliveryDays: 12 })
      .catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toMatchObject({
      statusCode: 400,
      code: "QUOTE_MARGIN_BELOW_FLOOR",
      floor: 10,
      margin: 5,
    });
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

  it("only looks up current offers", async () => {
    await service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 });
    expect(prisma.supplierOffer.findFirst).toHaveBeenCalledWith({
      where: { id: "o-1", projectId: "p-1", isCurrent: true },
    });
  });

  it("refuses a superseded (non-current) offer with a stale-offer message, not a bare 404", async () => {
    // The isCurrent: true lookup misses (superseded by a newer
    // generateOffers() run), but the offer still exists for this project —
    // an admin with a stale tab open, not a genuine IDOR/typo.
    prisma.supplierOffer.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "o-1" });
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(/قديم/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("carries a machine-readable code on the stale-offer refusal", async () => {
    prisma.supplierOffer.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "o-1" });
    const error: BadRequestException = await service
      .publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 })
      .catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toMatchObject({ statusCode: 400, code: "QUOTE_OFFER_STALE" });
  });

  it("supersedes the previous published quote", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue({ id: "q-old", status: "PUBLISHED" });
    await service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 });
    expect(prisma.projectQuote.updateMany).toHaveBeenCalledWith({
      where: { projectId: "p-1", status: "PUBLISHED" },
      data: { status: "SUPERSEDED" },
    });
  });

  it("refuses an offer with no supplier cost instead of treating it as zero", async () => {
    prisma.supplierOffer.findFirst.mockResolvedValue({ ...OFFER, supplierTotalPrice: null });
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(BadRequestException);
    // Must never reach the transaction (no quote written) for a costless offer.
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("locks the project row before superseding or creating the quote", async () => {
    const order: string[] = [];
    prisma.$queryRaw.mockImplementation(async () => {
      order.push("lock");
      return undefined;
    });
    prisma.projectQuote.updateMany.mockImplementation(async () => {
      order.push("supersede");
      return { count: 0 };
    });
    prisma.projectQuote.create.mockImplementation(async ({ data }: any) => {
      order.push("create");
      return { id: "q-1", ...data };
    });

    await service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 });

    expect(order).toEqual(["lock", "supersede", "create"]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("re-checks the award guard after the lock, inside the transaction", async () => {
    // Not-yet-awarded at the pre-flight read, but awarded by the time the
    // transaction acquires the row lock (a concurrent award raced us).
    prisma.projectOrder.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.projectQuote.create).not.toHaveBeenCalled();
  });

  it("re-checks the BOM under the lock: a customer edit after the pre-flight blocks the publish", async () => {
    prisma.project.findUnique
      .mockResolvedValueOnce(CONFIRMED_PROJECT) // pre-flight
      .mockResolvedValueOnce({ bomConfirmedAt: null }); // under the lock
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.projectQuote.create).not.toHaveBeenCalled();
    expect(prisma.project.update).not.toHaveBeenCalled();
  });

  it("re-checks the offer under the lock: offers superseded after the pre-flight block the publish", async () => {
    prisma.supplierOffer.findFirst
      .mockResolvedValueOnce(OFFER) // pre-flight
      .mockResolvedValueOnce(null); // under the lock
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toMatchObject({ response: { code: expect.any(String) } });
    expect(prisma.projectQuote.create).not.toHaveBeenCalled();
  });
});

describe("ProjectQuotesService.publish → customer notification", () => {
  let service: ProjectQuotesService;
  let prisma: any;
  let heard: any[];
  let off: () => void;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    prisma.project.findUnique.mockResolvedValue(CONFIRMED_PROJECT);
    prisma.supplierOffer.findFirst.mockResolvedValue(OFFER);
    prisma.projectQuote.create.mockImplementation(({ data }: any) => ({ id: "q-1", ...data }));
    service = new ProjectQuotesService(prisma);
    heard = [];
    off = onNotificationCreated((n) => {
      heard.push(n);
    });
  });
  afterEach(() => off());

  const publish = () =>
    service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 });

  it("notifies the project's customer after the commit, deep-linkable to the quote", async () => {
    const order: string[] = [];
    prisma.$transaction.mockImplementation(async (fn: any) => {
      const r = await fn(prisma);
      order.push("commit");
      return r;
    });
    prisma.notification.create.mockImplementation(async ({ data }: any) => {
      order.push("notify");
      return { id: "n-1", ...data };
    });

    await publish();

    expect(order).toEqual(["commit", "notify"]);
    const data = prisma.notification.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      userId: "cust-1",
      type: "QUOTE_REQUEST_ANSWERED",
      title: "عرض سعر مشروعك جاهز",
      message: 'عرض سعر مشروع "برج النيل": 120,000 ج.م — التسليم خلال 12 يوم',
      link: "/projects/p-1",
      metadata: expect.objectContaining({ projectId: "p-1", quoteId: "q-1" }),
    });
    expect(data.metadata.i18n).toMatchObject({ title: "projectQuote.published.title" });
    // Customer-safe: no supplier cost or offer id in the notice.
    expect(JSON.stringify(data)).not.toMatch(/100000|o-1|supplier/i);
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ id: "n-1", userId: "cust-1" });
  });

  it("does not notify when the publish rolls back", async () => {
    prisma.projectOrder.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    await expect(publish()).rejects.toThrow(ConflictException);
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(heard).toHaveLength(0);
  });

  it("a failing notification never fails the publish", async () => {
    prisma.notification.create.mockRejectedValue(new Error("db down"));
    (service as any).logger = { error: jest.fn() };
    const quote = await publish();
    expect(quote.id).toBe("q-1");
    expect((service as any).logger.error).toHaveBeenCalled();
  });
});

describe("ProjectQuotesService.getActiveQuote", () => {
  let service: ProjectQuotesService;
  let prisma: any;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    service = new ProjectQuotesService(prisma);
  });

  it("returns null while no quote has been published", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "u-1" });
    expect(await service.getActiveQuote("p-1", "u-1")).toBeNull();
  });

  it("never exposes the supplier cost, offer id or internal note", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "u-1" });
    prisma.projectQuote.findFirst.mockResolvedValue({
      id: "q-1",
      projectId: "p-1",
      offerId: "o-1",
      supplierCost: 100000,
      customerPrice: 120000,
      deliveryDays: 12,
      note: "internal only",
      status: "PUBLISHED",
      publishedAt: new Date("2026-09-20T00:00:00Z"),
      publishedById: "admin-1",
    });

    const view = await service.getActiveQuote("p-1", "u-1");
    expect(view).toEqual({
      id: "q-1",
      customerPrice: 120000,
      deliveryDays: 12,
      status: "PUBLISHED",
      publishedAt: new Date("2026-09-20T00:00:00Z"),
    });
  });

  it("refuses to serve another installer's project", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "someone-else" });
    await expect(service.getActiveQuote("p-1", "u-1")).rejects.toThrow(NotFoundException);
  });
});

describe("ProjectQuotesService.reject", () => {
  let service: ProjectQuotesService;
  let prisma: any;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "u-1" });
    // The row update returns the raw ProjectQuote (offerId, supplierCost,
    // note, publishedById and all); the service must project it down to
    // CustomerQuoteView before it ever reaches the caller (see the
    // "reject() never leaks..." test below).
    prisma.projectQuote.update = jest.fn().mockImplementation(({ data }: any) => ({
      id: "q-1",
      offerId: "o-1",
      supplierCost: 100000,
      customerPrice: 120000,
      deliveryDays: 12,
      note: "internal note, never customer-facing",
      publishedById: "admin-1",
      publishedAt: new Date("2026-09-20T00:00:00Z"),
      ...data,
    }));
    service = new ProjectQuotesService(prisma);
  });

  it("marks the quote rejected and returns the project to PENDING_QUOTES", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue({ id: "q-1", status: "PUBLISHED" });
    const rejected = await service.reject("p-1", "u-1", "السعر مرتفع");
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.customerPrice).toBe(120000);
    // The reason was persisted on the row...
    expect(prisma.projectQuote.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "REJECTED", rejectionReason: "السعر مرتفع" }),
      }),
    );
    expect(prisma.project.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "PENDING_QUOTES" }) }),
    );
  });

  it("reject() never leaks offerId, supplierCost, note or publishedById to the caller", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue({ id: "q-1", status: "PUBLISHED" });
    const rejected = await service.reject("p-1", "u-1", "السعر مرتفع");
    expect(rejected).toEqual({
      id: "q-1",
      customerPrice: 120000,
      deliveryDays: 12,
      status: "REJECTED",
      publishedAt: expect.any(Date),
    });
    expect((rejected as any).offerId).toBeUndefined();
    expect((rejected as any).supplierCost).toBeUndefined();
    expect((rejected as any).note).toBeUndefined();
    expect((rejected as any).publishedById).toBeUndefined();
    expect((rejected as any).rejectionReason).toBeUndefined();
  });

  it("refuses when there is no published quote", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    await expect(service.reject("p-1", "u-1", "لا")).rejects.toThrow(NotFoundException);
  });

  it("refuses to reject another installer's project", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "someone-else" });
    await expect(service.reject("p-1", "u-1", "لا")).rejects.toThrow(NotFoundException);
  });

  // Controller ruling: reject() must lock the project row inside a
  // transaction, then re-read the quote's status after the lock, the same
  // idiom publish() uses ("locks the project row before superseding"). This
  // stops a reject from racing a concurrent publish/supersede/accept and
  // guarantees it never flips a quote that is no longer PUBLISHED.
  it("locks the project row before re-reading and mutating the quote", async () => {
    const order: string[] = [];
    prisma.$queryRaw.mockImplementation(async () => {
      order.push("lock");
      return undefined;
    });
    prisma.projectQuote.findFirst.mockImplementation(async () => {
      order.push("read-quote");
      return { id: "q-1", status: "PUBLISHED" };
    });
    prisma.projectQuote.update.mockImplementation(async ({ data }: any) => {
      order.push("update-quote");
      return { id: "q-1", customerPrice: 120000, deliveryDays: 12, publishedAt: new Date(), ...data };
    });
    prisma.project.update.mockImplementation(async () => {
      order.push("update-project");
      return {};
    });

    await service.reject("p-1", "u-1", "السعر مرتفع");

    expect(order).toEqual(["lock", "read-quote", "update-quote", "update-project"]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("never flips a quote that raced to non-PUBLISHED status under the lock", async () => {
    // The pre-lock world still shows PUBLISHED, but by the time the lock is
    // held (e.g. a concurrent publish() superseded it, or it was accepted),
    // the status query — which runs inside the transaction, after the lock —
    // no longer finds a PUBLISHED row for this project.
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    await expect(service.reject("p-1", "u-1", "السعر مرتفع")).rejects.toThrow(NotFoundException);
    expect(prisma.projectQuote.update).not.toHaveBeenCalled();
  });
});
