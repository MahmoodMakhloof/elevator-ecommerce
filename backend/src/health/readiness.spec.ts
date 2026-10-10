import { Test } from "@nestjs/testing";
import { HealthController } from "./health.controller";
import { HealthModule } from "./health.module";
import { MailModule } from "../common/mail/mail.module";
import { RedisHealthRegistry, RedisLinkStatus } from "../common/redis-link";

/**
 * An unconfigured mailer must be visible to ops, not only to whoever reads
 * the startup log.
 *
 * Password reset, invoices and order notifications all depend on SMTP, and
 * with SMTP_HOST unset every send silently returns { sent: false }. The
 * failure mode is invisible: the app is up, orders work, and customers simply
 * never receive anything — which is exactly how the reset flow shipped dead in
 * the first place. /health/readiness gives a monitor something to alert on.
 */
describe("HealthController readiness", () => {
  const withMail = (isConfigured: boolean) =>
    new HealthController({ isConfigured } as any);

  it("public readiness says only ok/degraded — never which config is missing", () => {
    const result = withMail(false).readiness();

    expect(result).toEqual({ status: "degraded" });
    expect(JSON.stringify(result)).not.toContain("SMTP");
  });

  it("admin details report degraded when SMTP is not configured", () => {
    const result = withMail(false).readinessDetails();

    expect(result.status).toBe("degraded");
    expect(result.checks.email).toEqual(
      expect.objectContaining({ ok: false }),
    );
    // Names the missing variable so the fix is obvious from the alert alone.
    expect(JSON.stringify(result)).toContain("SMTP_HOST");
  });

  it("reports ok once SMTP is configured", () => {
    expect(withMail(true).readiness()).toEqual({ status: "ok" });
    const result = withMail(true).readinessDetails();

    expect(result.status).toBe("ok");
    expect(result.checks.email.ok).toBe(true);
  });

  it("never leaks the SMTP credentials it is reporting on", () => {
    process.env.SMTP_PASS = "super-secret";
    const serialized = JSON.stringify(withMail(true).readinessDetails());

    expect(serialized).not.toContain("super-secret");
    delete process.env.SMTP_PASS;
  });

  /**
   * The controller gained a constructor dependency, and MailModule is @Global
   * rather than imported by HealthModule. Constructing the controller by hand
   * (as the tests above do) would not catch a wiring mistake, and the e2e
   * suite that normally would could not be run in the session this was
   * written. So resolve it through the real module graph.
   */
  it("resolves MailService through the real module graph", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MailModule, HealthModule],
    }).compile();

    const controller = moduleRef.get(HealthController);
    expect(controller.readinessDetails().checks.email).toBeDefined();
    await moduleRef.close();
  });

  describe("redis", () => {
    const status = (state: RedisLinkStatus["state"]): RedisLinkStatus => ({
      state,
      available: state === "ready",
      since: new Date(0).toISOString(),
      lastError: state === "down" ? "connect ECONNREFUSED" : null,
    });
    const withRedis = (states: Record<string, RedisLinkStatus["state"]>) => {
      const registry = new RedisHealthRegistry();
      for (const [name, state] of Object.entries(states)) registry.register(name, { redisStatus: status(state) });
      return new HealthController({ isConfigured: true } as any, registry);
    };

    it("is ok while every Redis dependency is connected (or deliberately disabled)", () => {
      expect(withRedis({ throttler: "ready", "cron-lock": "disabled" }).readiness()).toEqual({ status: "ok" });
    });

    it("degrades publicly, and names the dependency for admins, while Redis is down", () => {
      const c = withRedis({ throttler: "down", "cron-lock": "ready" });
      expect(c.readiness()).toEqual({ status: "degraded" });
      const details = c.readinessDetails();
      expect(details.checks.redis.ok).toBe(false);
      expect(details.checks.redis.detail).toContain("throttler");
      expect(details.checks.redis.links.throttler.state).toBe("down");
    });
  });
});
