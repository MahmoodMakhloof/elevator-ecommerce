import { Test } from "@nestjs/testing";
import { HealthController } from "./health.controller";
import { HealthModule } from "./health.module";
import { MailModule } from "../common/mail/mail.module";
import { PrismaModule } from "../prisma/prisma.module";
import {
  CheckResult,
  ReadinessService,
  isRedisRequired,
  summarize,
  withTimeout,
} from "./readiness.service";

/**
 * Readiness must answer "can this instance serve traffic": the deploy gate
 * waits on it, and a 200 from a backend whose database is unreachable is
 * exactly the false green it exists to prevent. It also must never tell an
 * anonymous caller which dependency is missing, nor leak connection strings
 * or driver errors even to admins.
 */

const SECRET_DB_ERROR =
  "Can't reach database server at `mysql:3306` (mysql://montra:hunter2@mysql:3306/montra)";

const never = () => new Promise<never>(() => undefined);

interface Fakes {
  db?: () => Promise<unknown>;
  catalogCount?: () => Promise<number>;
  mailConfigured?: boolean;
  redisEnabled?: boolean;
  redisPing?: () => Promise<void>;
}

function makeService(f: Fakes = {}) {
  const prisma = {
    $queryRaw: jest.fn(() => (f.db ?? (async () => [{ 1: 1 }]))()),
    cabinOptionGroup: { count: jest.fn(() => (f.catalogCount ?? (async () => 4))()) },
  };
  const mail = { isConfigured: f.mailConfigured ?? true };
  const redis = {
    enabled: f.redisEnabled ?? true,
    ping: jest.fn(f.redisPing ?? (async () => undefined)),
  };
  const service = new ReadinessService(prisma as any, mail as any, redis as any);
  service.timeoutMs = 50;
  return { service, prisma, redis };
}

const ok = (required = false): CheckResult => ({ state: "ok", required });
const failed = (required = false): CheckResult => ({ state: "failed", required });

describe("summarize", () => {
  it("is ok when every check passes or is skipped", () => {
    expect(summarize({ a: ok(true), b: ok(), c: { state: "skipped", required: true } })).toBe("ok");
  });

  it("is degraded when only optional checks fail", () => {
    expect(summarize({ db: ok(true), redis: failed(false) })).toBe("degraded");
  });

  it("is unavailable when any mandatory check fails", () => {
    expect(summarize({ db: failed(true), redis: ok() })).toBe("unavailable");
    expect(summarize({ db: failed(true), redis: failed() })).toBe("unavailable");
  });
});

describe("isRedisRequired", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["false", false],
    ["0", false],
    ["true", true],
    ["TRUE", true],
    ["1", true],
    [" yes ", true],
  ])("READINESS_REDIS_REQUIRED=%p -> %p", (value, expected) => {
    expect(isRedisRequired({ READINESS_REDIS_REQUIRED: value } as any)).toBe(expected);
  });
});

describe("withTimeout", () => {
  it("resolves with the value when fast enough", async () => {
    await expect(withTimeout(async () => 7, 50)).resolves.toBe(7);
  });

  it("rejects when the call hangs past the bound", async () => {
    await expect(withTimeout(never, 20)).rejects.toThrow("timeout");
  });
});

describe("ReadinessService.evaluate", () => {
  const savedEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("is ok when DB, Redis, mail and the cabin catalog are all fine", async () => {
    const { service, prisma } = makeService();
    const report = await service.evaluate();

    expect(report.status).toBe("ok");
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(report.checks.database).toEqual(expect.objectContaining({ state: "ok", required: true }));
    expect(report.checks.redis.state).toBe("ok");
  });

  it("is unavailable when the database query fails — without echoing the driver error", async () => {
    const { service } = makeService({
      db: async () => {
        throw new Error(SECRET_DB_ERROR);
      },
    });
    const report = await service.evaluate();

    expect(report.status).toBe("unavailable");
    expect(report.checks.database.state).toBe("failed");
    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("mysql:3306");
  });

  it("is unavailable (bounded) when the database hangs", async () => {
    const { service } = makeService({ db: never });
    const started = Date.now();
    const report = await service.evaluate();

    expect(Date.now() - started).toBeLessThan(1000);
    expect(report.status).toBe("unavailable");
    expect(report.checks.database.detail).toContain("timeout");
  });

  it("treats Redis as optional by default: down => degraded, not 503", async () => {
    delete process.env.READINESS_REDIS_REQUIRED;
    const { service } = makeService({
      redisPing: async () => {
        throw new Error("connect ECONNREFUSED 172.18.0.3:6379");
      },
    });
    const report = await service.evaluate();

    expect(report.status).toBe("degraded");
    expect(report.checks.redis).toEqual(expect.objectContaining({ state: "failed", required: false }));
    expect(JSON.stringify(report)).not.toContain("172.18.0.3");
  });

  it("makes a Redis outage fatal when READINESS_REDIS_REQUIRED=true", async () => {
    process.env.READINESS_REDIS_REQUIRED = "true";
    const { service } = makeService({ redisPing: never });
    const report = await service.evaluate();

    expect(report.status).toBe("unavailable");
    expect(report.checks.redis.required).toBe(true);
  });

  it("skips Redis when the app runs without it (THROTTLE_STORAGE=memory)", async () => {
    const { service, redis } = makeService({ redisEnabled: false });
    const report = await service.evaluate();

    expect(report.status).toBe("ok");
    expect(report.checks.redis.state).toBe("skipped");
    expect(redis.ping).not.toHaveBeenCalled();
  });

  it("reports degraded (business readiness) when no active cabin catalog exists", async () => {
    const { service } = makeService({ catalogCount: async () => 0 });
    const report = await service.evaluate();

    expect(report.status).toBe("degraded");
    expect(report.checks.cabinCatalog.state).toBe("failed");
    expect(report.checks.cabinCatalog.detail).toMatch(/cabin/i);
  });

  it("reports degraded when SMTP is not configured, naming the variable to set", async () => {
    const { service } = makeService({ mailConfigured: false });
    const report = await service.evaluate();

    expect(report.status).toBe("degraded");
    expect(report.checks.email.detail).toContain("SMTP_HOST");
  });

  it("never leaks the SMTP password it is reporting on", async () => {
    process.env.SMTP_PASS = "super-secret";
    const { service } = makeService();
    expect(JSON.stringify(await service.evaluate())).not.toContain("super-secret");
  });
});

describe("ReadinessService storage check", () => {
  const withStorage = (probe: () => Promise<void>) => {
    const { prisma } = makeService();
    const service = new ReadinessService(
      prisma as any,
      { isConfigured: true } as any,
      { enabled: false } as any,
      undefined,
      { driver: "local", probe: jest.fn(probe) } as any,
    );
    service.timeoutMs = 50;
    return service;
  };
  const saved = process.env.READINESS_STORAGE_REQUIRED;
  const restore = () => {
    if (saved === undefined) delete process.env.READINESS_STORAGE_REQUIRED;
    else process.env.READINESS_STORAGE_REQUIRED = saved;
  };

  it("required by default (and when the compose pass-through is empty): unwritable storage => unavailable", async () => {
    try {
      for (const v of [undefined, "", "true"]) {
        if (v === undefined) delete process.env.READINESS_STORAGE_REQUIRED;
        else process.env.READINESS_STORAGE_REQUIRED = v;
        const r = await withStorage(async () => {
          throw new Error("EACCES: permission denied, open '/app/uploads/.probe'");
        }).evaluate();
        expect(r.checks.storage).toMatchObject({ state: "failed", required: true });
        expect(r.status).toBe("unavailable");
        expect(JSON.stringify(r)).not.toContain("EACCES");
      }
    } finally {
      restore();
    }
  });

  it("READINESS_STORAGE_REQUIRED=false => the same failure only degrades", async () => {
    try {
      process.env.READINESS_STORAGE_REQUIRED = "false";
      const r = await withStorage(async () => {
        throw new Error("EACCES");
      }).evaluate();
      expect(r.checks.storage).toMatchObject({ state: "failed", required: false });
      expect(r.status).toBe("degraded");
    } finally {
      restore();
    }
  });

  it("writable storage => ok", async () => {
    try {
      delete process.env.READINESS_STORAGE_REQUIRED;
      const r = await withStorage(async () => undefined).evaluate();
      expect(r.checks.storage).toMatchObject({ state: "ok", required: true });
    } finally {
      restore();
    }
  });
});

describe("ReadinessService redis links (rate limiter / cron lock connections)", () => {
  const build = (links: Record<string, { state: string }>) => {
    const prisma = { $queryRaw: jest.fn(async () => 1), cabinOptionGroup: { count: jest.fn(async () => 1) } };
    const registry = { snapshot: () => links };
    return new ReadinessService(prisma as any, { isConfigured: true } as any, { enabled: false } as any, registry as any);
  };

  it("is degraded, never unavailable, while a link is down, and names it for admins", async () => {
    const report = await build({ throttler: { state: "ready" }, cronLock: { state: "reconnecting" } }).evaluate();
    expect(report.status).toBe("degraded");
    expect(report.checks.redisLinks).toMatchObject({ state: "failed", required: false });
    expect(report.checks.redisLinks.detail).toContain("cronLock");
  });

  it("ok when every link is ready or deliberately disabled", async () => {
    const report = await build({ throttler: { state: "disabled" }, cronLock: { state: "ready" } }).evaluate();
    expect(report.checks.redisLinks.state).toBe("ok");
  });
});

describe("ReadinessService.report caching", () => {
  it("coalesces concurrent probes and caches within the TTL", async () => {
    const { service, prisma } = makeService();
    let now = 1_000;
    const clock = () => now;

    await Promise.all([service.report(clock), service.report(clock), service.report(clock)]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);

    now += service.cacheTtlMs - 1;
    await service.report(clock);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);

    now += 2;
    await service.report(clock);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });
});

describe("HealthController readiness", () => {
  const controllerWith = (f: Fakes) => new HealthController(makeService(f).service);
  const fakeRes = () => {
    const res: any = { statusCode: 200 };
    res.status = jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    });
    return res;
  };

  it("public readiness says only the status word — never which dependency", async () => {
    const res = fakeRes();
    const body = await controllerWith({ mailConfigured: false }).readiness(res);

    expect(body).toEqual({ status: "degraded" });
    expect(res.statusCode).toBe(200);
    expect(JSON.stringify(body)).not.toContain("SMTP");
  });

  it("answers 503 when a mandatory dependency is down", async () => {
    const res = fakeRes();
    const body = await controllerWith({
      db: async () => {
        throw new Error(SECRET_DB_ERROR);
      },
    }).readiness(res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(body).toEqual({ status: "unavailable" });
  });

  it("answers 200 ok when everything is healthy", async () => {
    const res = fakeRes();
    expect(await controllerWith({}).readiness(res)).toEqual({ status: "ok" });
    expect(res.status).not.toHaveBeenCalled();
  });

  it("admin details carry per-check state", async () => {
    const result = await controllerWith({ catalogCount: async () => 0 }).readinessDetails();

    expect(result.status).toBe("degraded");
    expect(result.checks.cabinCatalog.state).toBe("failed");
    expect(result.checks.database.state).toBe("ok");
  });

  /**
   * MailModule and PrismaModule are @Global rather than imported by
   * HealthModule. Constructing the controller by hand would not catch a
   * wiring mistake, so resolve it through the real module graph (compile
   * only: no DB connection is opened).
   */
  it("resolves its dependencies through the real module graph", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, MailModule, HealthModule],
    }).compile();

    expect(moduleRef.get(HealthController)).toBeInstanceOf(HealthController);
    expect(moduleRef.get(ReadinessService)).toBeInstanceOf(ReadinessService);
    await moduleRef.close();
  });
});
