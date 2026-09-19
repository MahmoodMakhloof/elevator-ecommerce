import { HealthController } from "./health.controller";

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

  it("reports degraded when SMTP is not configured", () => {
    const result = withMail(false).readiness();

    expect(result.status).toBe("degraded");
    expect(result.checks.email).toEqual(
      expect.objectContaining({ ok: false }),
    );
    // Names the missing variable so the fix is obvious from the alert alone.
    expect(JSON.stringify(result)).toContain("SMTP_HOST");
  });

  it("reports ok once SMTP is configured", () => {
    const result = withMail(true).readiness();

    expect(result.status).toBe("ok");
    expect(result.checks.email.ok).toBe(true);
  });

  it("never leaks the SMTP credentials it is reporting on", () => {
    process.env.SMTP_PASS = "super-secret";
    const serialized = JSON.stringify(withMail(true).readiness());

    expect(serialized).not.toContain("super-secret");
    delete process.env.SMTP_PASS;
  });
});
