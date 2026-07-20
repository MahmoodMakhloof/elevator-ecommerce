/**
 * Jest global setup.
 *
 * Some production code legitimately refuses to run without configuration —
 * `item-token.util.ts` throws "JWT_SECRET is required for item tokens" rather
 * than silently sealing tokens with an empty key. That is correct behaviour,
 * but unit tests never loaded a .env, so any spec reaching that path failed.
 *
 * Set deterministic test defaults here instead of sprinkling process.env
 * assignments through individual specs. Real values are never used: `??=`
 * means a value provided by CI or the shell always wins.
 */
process.env.NODE_ENV ??= "test";
process.env.JWT_SECRET ??= "test-jwt-secret-not-used-outside-unit-tests";
