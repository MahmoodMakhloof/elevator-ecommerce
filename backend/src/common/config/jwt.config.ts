/**
 * Resolves the JWT signing/verification secret.
 *
 * SECURITY: A hardcoded fallback secret means anyone who reads the source can
 * forge tokens (including admin tokens), so we fail fast if JWT_SECRET is
 * missing or too short in every environment.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  const minLength = 32;

  if (!secret || secret.trim().length < minLength) {
    throw new Error(
      `JWT_SECRET environment variable is required and must be at least ${minLength} characters. ` +
        'Refusing to start with an insecure default secret.',
    );
  }

  return secret;
}
