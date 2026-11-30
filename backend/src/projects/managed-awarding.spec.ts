import { ProjectsController } from "./projects.controller";
import { OffersService } from "./offers.service";
import { ProjectQuotesService } from "./project-quotes.service";
import { ProjectsService } from "./projects.service";
import {
  PROJECT_AWARDING_RETIRED_CODE,
  __setManagedAwardingRetiredForTests,
  isManagedAwardingRetired,
} from "./managed-awarding";

/** Montra-managed awarding is retired: new use answers 410 Gone; history stays readable. */
describe("managed awarding retired (410 Gone)", () => {
  const expectGone = (err: any) => {
    expect(err.getStatus()).toBe(410);
    expect(err.getResponse()).toMatchObject({ statusCode: 410, code: PROJECT_AWARDING_RETIRED_CODE });
  };
  const catchSync = (fn: () => unknown) => {
    try {
      fn();
    } catch (err) {
      return err;
    }
    throw new Error("expected a throw");
  };
  const catchAsync = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (err) {
      return err;
    }
    throw new Error("expected a rejection");
  };

  it("is retired by default", () => {
    expect(isManagedAwardingRetired()).toBe(true);
  });

  it("customer and admin project routes answer 410 before touching any service", () => {
    const projectsService = { acceptOffer: jest.fn() };
    const offersService = { generateOffers: jest.fn(), getOffers: jest.fn() };
    const quotes = { reject: jest.fn(), getActiveQuote: jest.fn() };
    const controller = new ProjectsController(projectsService as any, offersService as any, {} as any, quotes as any);
    expectGone(catchSync(() => controller.acceptQuote()));
    expectGone(catchSync(() => controller.rejectQuote()));
    expectGone(catchSync(() => controller.acceptOffer()));
    expectGone(catchSync(() => controller.generateOffers()));
    expect(projectsService.acceptOffer).not.toHaveBeenCalled();
    expect(offersService.generateOffers).not.toHaveBeenCalled();
    expect(quotes.reject).not.toHaveBeenCalled();
  });

  it("history reads still work: GET :id/quote and admin offers", async () => {
    const quotes = { getActiveQuote: jest.fn().mockResolvedValue({ id: "q1", status: "ACCEPTED" }) };
    const offersService = { getOffers: jest.fn().mockResolvedValue([{ id: "o1" }]) };
    const controller = new ProjectsController({} as any, offersService as any, {} as any, quotes as any);
    expect(await controller.getQuote("p1", { id: "u1" })).toEqual({ id: "q1", status: "ACCEPTED" });
    expect(await controller.getOffers("p1", { id: "a1", role: "ADMIN" })).toEqual([{ id: "o1" }]);
  });

  it("services refuse new use (covers the admin publish controller too)", async () => {
    const prisma = new Proxy({}, { get: () => { throw new Error("prisma must not be touched"); } });
    expectGone(await catchAsync(new OffersService(prisma as any, {} as any).generateOffers("p1", "a1", "ADMIN")));
    const quotes = new ProjectQuotesService(prisma as any);
    expectGone(await catchAsync(quotes.publish("p1", "a1", { offerId: "o1" } as any)));
    expectGone(await catchAsync(quotes.reject("p1", "u1", "too expensive")));
    const projects = new ProjectsService(prisma as any, {} as any, {} as any);
    expectGone(await catchAsync(projects.acceptOffer("p1", "u1", "q1")));
  });

  it("confirming a BOM keeps the project DRAFT and generates no offers", async () => {
    const update = jest.fn().mockImplementation(({ data }) => ({ id: "p1", status: "DRAFT", ...data }));
    const prisma = {
      project: {
        findFirst: jest.fn().mockResolvedValue({ id: "p1", status: "DRAFT", bomConfirmedAt: null, bomItems: [{ id: "b1" }], _count: { projectOrders: 0 } }),
        update,
      },
    };
    const offers = { generateOffers: jest.fn() };
    const projects = new ProjectsService(prisma as any, {} as any, offers as any);
    const result: any = await projects.confirmBom("p1", "u1");
    expect(update.mock.calls[0][0].data.status).toBeUndefined();
    expect(update.mock.calls[0][0].data.bomConfirmedAt).toBeInstanceOf(Date);
    expect(result.status).toBe("DRAFT");
    expect(offers.generateOffers).not.toHaveBeenCalled();
  });

  it("the test hook re-enables the legacy path deliberately", () => {
    __setManagedAwardingRetiredForTests(false);
    expect(isManagedAwardingRetired()).toBe(false);
    __setManagedAwardingRetiredForTests(true);
  });
});
