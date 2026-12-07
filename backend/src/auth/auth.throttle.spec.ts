import { AuthController } from "./auth.controller";

// The package root does not re-export these. @Throttle stores one entry per
// throttler name, suffixing the base key — so the "default" throttler lands on
// "THROTTLER:LIMITdefault" / "THROTTLER:TTLdefault", holding raw numbers.
const THROTTLER_LIMIT_DEFAULT = "THROTTLER:LIMITdefault";
const THROTTLER_TTL_DEFAULT = "THROTTLER:TTLdefault";

/**
 * Credential endpoints must carry their own, much tighter limit than the
 * app-wide ThrottlerGuard default (100 req/min/IP). Without it, and with no
 * account lockout anywhere in the codebase, /auth/login accepts ~6,000
 * credential-stuffing attempts per hour per IP.
 *
 * These assert the decorator is present and strict, so a refactor cannot drop
 * it silently — the counting itself is the throttler's own job.
 */
describe("auth credential endpoints are rate limited", () => {
  const handlers = [
    ["login", AuthController.prototype.login],
    ["register", AuthController.prototype.register],
    ["forgotPassword", AuthController.prototype.forgotPassword],
    ["resetPassword", AuthController.prototype.resetPassword],
    ["verifyEmail", AuthController.prototype.verifyEmail],
    ["resendEmailCode", AuthController.prototype.resendEmailCode],
    ["requestOtp", AuthController.prototype.requestOtp],
    ["linkPhone", AuthController.prototype.linkPhone],
  ] as const;

  it.each(handlers)("%s declares a throttle", (_name, handler) => {
    expect(Reflect.getMetadata(THROTTLER_LIMIT_DEFAULT, handler)).toBeDefined();
    expect(Reflect.getMetadata(THROTTLER_TTL_DEFAULT, handler)).toBeDefined();
  });

  it.each(handlers)(
    "%s is far stricter than the global 100/min default",
    (_name, handler) => {
      const limit = Number(Reflect.getMetadata(THROTTLER_LIMIT_DEFAULT, handler));
      const ttl = Number(Reflect.getMetadata(THROTTLER_TTL_DEFAULT, handler));

      expect(limit).toBeLessThanOrEqual(10);
      expect(ttl).toBeGreaterThanOrEqual(60000);
    },
  );

  it("leaves logout alone — signing out must never be rate limited", () => {
    expect(
      Reflect.getMetadata(THROTTLER_LIMIT_DEFAULT, AuthController.prototype.logout),
    ).toBeUndefined();
  });
});
