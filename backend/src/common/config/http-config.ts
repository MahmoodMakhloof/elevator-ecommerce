/**
 * Transport settings read from the environment by main.ts (CORS origins, JSON
 * body limit). Pure, unit-tested in http-config.spec.ts. Boot validation of the
 * same variables lives in env.validation.ts. docs/OPERATIONS.md «Environment».
 */

/** Local dev defaults when neither CORS_ORIGINS nor CORS_ORIGIN is set (production refuses to boot that way). */
export const DEV_CORS_ORIGINS =
  'http://localhost:3001,http://127.0.0.1:3001,http://localhost:3002,http://127.0.0.1:3002,http://localhost:3003,http://127.0.0.1:3003,http://localhost:3000,http://127.0.0.1:3000';

/** Same as body-parser's own default: nothing changes unless JSON_BODY_LIMIT is set. */
export const DEFAULT_JSON_BODY_LIMIT = '100kb';

export interface CorsSettings {
  /** CORS_ORIGINS="*": any origin, credentials off. */
  allowAll: boolean;
  /** Explicit allow-list, with localhost ↔ 127.0.0.1 twins added. */
  origins: string[];
}

export function resolveCorsOrigins(env: NodeJS.ProcessEnv = process.env): CorsSettings {
  const raw = env.CORS_ORIGINS || env.CORS_ORIGIN || DEV_CORS_ORIGINS;
  if (raw.trim() === '*') return { allowAll: true, origins: [] };
  const expanded = new Set<string>();
  for (const origin of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    expanded.add(origin);
    try {
      const u = new URL(origin);
      const protocol = u.protocol.endsWith(':') ? u.protocol.slice(0, -1) : u.protocol;
      const port = u.port ? `:${u.port}` : '';
      // Expand localhost <-> 127.0.0.1 equivalents to avoid common dev mismatches.
      if (u.hostname === 'localhost') expanded.add(`${protocol}://127.0.0.1${port}`);
      if (u.hostname === '127.0.0.1') expanded.add(`${protocol}://localhost${port}`);
    } catch {
      // Ignore malformed entries (env validation warns about them).
    }
  }
  return { allowAll: false, origins: Array.from(expanded) };
}

/**
 * Decision for one request's Origin. `true` = echo the origin in
 * Access-Control-Allow-Origin; `false` = send no CORS headers. A disallowed or
 * missing origin is never an error: throwing from the cors callback turns the
 * preflight into a 500. The browser refuses the response on its own when
 * Access-Control-Allow-Origin is absent.
 */
export function isCorsOriginAllowed(
  origin: string | undefined,
  settings: CorsSettings,
): boolean {
  if (settings.allowAll) return true;
  if (!origin) return false;
  return settings.origins.includes(origin);
}

export function jsonBodyLimit(env: NodeJS.ProcessEnv = process.env): string {
  const v = (env.JSON_BODY_LIMIT ?? '').trim();
  return v || DEFAULT_JSON_BODY_LIMIT;
}
