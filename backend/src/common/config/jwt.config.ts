/**
 * Resolves the JWT signing/verification secret.
 *
 * SECURITY: In production we refuse to start with an insecure default. A
 * hardcoded fallback secret means anyone who reads the source can forge tokens
 * (including admin tokens), so we fail fast if JWT_SECRET is missing in prod.
 *
 * In non-production environments we allow a clearly-marked development default
 * to keep local setup frictionless, but emit a loud warning.
 */
let warned = false;

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (secret && secret.trim().length > 0) {
    return secret;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET environment variable is required in production. ' +
        'Refusing to start with an insecure default secret.',
    );
  }

  if (!warned) {
    // eslint-disable-next-line no-console
    console.warn(
      '⚠️  JWT_SECRET is not set — using an insecure development-only default. ' +
        'Set JWT_SECRET in your environment before deploying.',
    );
    warned = true;
  }

  return 'dev-only-insecure-secret-change-me';
}
