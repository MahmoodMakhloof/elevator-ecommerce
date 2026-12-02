import { parseRegistryNumber, readRegistryNumber, readRegistryNumbers, registryNumberDefault } from "./settings-reader";

const prismaWith = (rows: Array<{ key: string; value: string | null }>) => ({
  systemSetting: { findMany: jest.fn(async () => rows) },
});

describe("settings reader", () => {
  const OLD_ENV = process.env;
  beforeEach(() => {
    process.env = { ...OLD_ENV };
    delete process.env.SERVICE_JOBS_PER_DAY;
  });
  afterAll(() => {
    process.env = OLD_ENV;
  });

  it("uses the registry default when nothing is stored", async () => {
    expect(await readRegistryNumber(prismaWith([]), "tenders.createPerDay")).toBe(10);
  });

  it("prefers a stored value inside the bounds", async () => {
    const prisma = prismaWith([{ key: "tenders.createPerDay", value: "4" }]);
    expect(await readRegistryNumber(prisma, "tenders.createPerDay")).toBe(4);
  });

  it("ignores a stored value that is blank, garbage or out of bounds", async () => {
    for (const value of ["", "abc", "0", "5000", null]) {
      const prisma = prismaWith([{ key: "tenders.createPerDay", value }]);
      expect(await readRegistryNumber(prisma, "tenders.createPerDay")).toBe(10);
    }
  });

  it("falls back to the legacy env var, then the default", async () => {
    process.env.SERVICE_JOBS_PER_DAY = "9";
    expect(await readRegistryNumber(prismaWith([]), "services.jobsPerDay")).toBe(9);
    const stored = prismaWith([{ key: "services.jobsPerDay", value: "3" }]);
    expect(await readRegistryNumber(stored, "services.jobsPerDay")).toBe(3);
  });

  it("never throws when the database read fails", async () => {
    const prisma = { systemSetting: { findMany: jest.fn(async () => { throw new Error("down"); }) } };
    expect(await readRegistryNumbers(prisma, ["moderation.reportsPerDay", "returns.escalationDays"])).toEqual({
      "moderation.reportsPerDay": 20,
      "returns.escalationDays": 3,
    });
    expect(await readRegistryNumber(undefined as any, "returns.escalationDays")).toBe(3);
  });

  it("reads several keys with one query", async () => {
    const prisma = prismaWith([{ key: "listings.priceWarnDeviationPct", value: "30" }]);
    const v = await readRegistryNumbers(prisma, ["listings.priceReviewDeviationPct", "listings.priceWarnDeviationPct"]);
    expect(v).toEqual({ "listings.priceReviewDeviationPct": 50, "listings.priceWarnDeviationPct": 30 });
    expect(prisma.systemSetting.findMany).toHaveBeenCalledTimes(1);
  });

  it("parses and defaults by key", () => {
    expect(parseRegistryNumber("returns.escalationDays", "7")).toBe(7);
    expect(parseRegistryNumber("returns.escalationDays", "0")).toBeNull();
    expect(parseRegistryNumber("no.such.key", "7")).toBeNull();
    expect(registryNumberDefault("moderation.reportsPerDay")).toBe(20);
    expect(() => registryNumberDefault("no.such.key")).toThrow();
  });
});
