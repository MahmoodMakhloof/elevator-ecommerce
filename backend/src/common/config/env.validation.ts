/**
 * Boot-time environment check (fail fast, one clear list). Runs as
 * ConfigModule.forRoot({ validate }) — right after .env is loaded and before
 * any module (Prisma, storage, throttler) starts — so a broken deploy dies
 * with "these N variables are wrong" instead of a driver stack trace or a
 * half-working server. See docs/OPERATIONS.md «Environment».
 *
 * errors   → the process does not start (core config that cannot work).
 * warnings → logged once; optional integrations that are off or half set
 *            (they stay dormant exactly as before, nothing changes at runtime).
 *
 * Pure (validateEnv) so it is unit-tested in env.validation.spec.ts. Messages
 * name variables only, never their values.
 */
import { parseDsn } from '../../monitoring/sentry-lite';
import { readSmsConfig } from '../../auth/otp/sms-provider';

import { readTotpKey } from '../../auth/totp/totp-crypto';

export interface EnvReport {
  errors: string[];
  warnings: string[];
}

const MIN_JWT_SECRET = 32;

const INT_VARS = [
  'PORT',
  'RATE_LIMIT_TTL_MS',
  'RATE_LIMIT_LIMIT',
  'AUTH_RATE_LIMIT',
  'AUTH_RATE_LIMIT_TTL_MS',
  'ORDER_CREATE_RATE_LIMIT',
  'ORDER_CREATE_RATE_TTL_MS',
  'OTP_MAX_PER_PHONE_PER_DAY',
  'OTP_MAX_GLOBAL_PER_DAY',
  'REVEAL_RATE_LIMIT',
  'REVEAL_RATE_LIMIT_TTL_MS',
] as const;

/** "100kb", "1mb", "512000" — what body-parser accepts. */
export const BODY_LIMIT_RE = /^\d+(?:\.\d+)?\s*(?:b|kb|mb)?$/i;

const isTrue = (v: string | undefined) => /^(1|true|yes)$/i.test((v ?? '').trim());
const set = (v: string | undefined) => !!(v ?? '').trim();

export function corsOriginsOf(env: NodeJS.ProcessEnv): string | undefined {
  return env.CORS_ORIGINS || env.CORS_ORIGIN;
}

export function validateEnv(env: NodeJS.ProcessEnv): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const production = (env.NODE_ENV ?? '').trim() === 'production';

  // ── core ──────────────────────────────────────────────────────────────────
  const db = (env.DATABASE_URL ?? '').trim().replace(/^["']|["']$/g, '');
  if (!db) errors.push('DATABASE_URL is not set');
  else if (!/^mysql:\/\//i.test(db)) errors.push('DATABASE_URL must be a mysql:// URL');

  const jwt = env.JWT_SECRET ?? '';
  if (jwt.trim().length < MIN_JWT_SECRET) errors.push(`JWT_SECRET must be set and at least ${MIN_JWT_SECRET} characters`);

  for (const k of INT_VARS) {
    const v = env[k];
    if (v === undefined || v.trim() === '') continue;
    if (!/^\d+$/.test(v.trim()) || Number(v) <= 0) errors.push(`${k} must be a positive whole number`);
  }
  if (set(env.JSON_BODY_LIMIT) && !BODY_LIMIT_RE.test(env.JSON_BODY_LIMIT!.trim())) {
    errors.push('JSON_BODY_LIMIT must look like 100kb, 1mb or a byte count');
  }

  // ── CORS ──────────────────────────────────────────────────────────────────
  const cors = corsOriginsOf(env);
  if (production) {
    if (!set(cors)) {
      errors.push('CORS_ORIGINS is not set (production needs the exact site origins, comma-separated)');
    } else if (cors!.trim() === '*') {
      errors.push('CORS_ORIGINS="*" is not allowed in production (it disables cookie sign-in); list the site origins');
    }
  }
  if (set(cors) && cors!.trim() !== '*') {
    const bad = cors!
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((o) => !/^https?:\/\/[^/\s]+$/i.test(o));
    // Never matches a browser Origin (e.g. a trailing slash), so it is dead weight, not fatal.
    if (bad.length) warnings.push(`CORS_ORIGINS has ${bad.length} entr${bad.length === 1 ? 'y' : 'ies'} that are not origins (scheme://host[:port], no path)`);
  }

  // ── storage ───────────────────────────────────────────────────────────────
  if ((env.STORAGE_DRIVER ?? 'local').trim().toLowerCase() === 's3') {
    const missing = ['S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_PUBLIC_BUCKET', 'S3_PRIVATE_BUCKET', 'STORAGE_PUBLIC_URL'].filter(
      (k) => !set(env[k]),
    );
    if (missing.length) errors.push(`STORAGE_DRIVER=s3 but missing: ${missing.join(', ')}`);
  }

  // ── optional integrations (warnings only: they stay dormant) ─────────────
  if (set(env.SENTRY_DSN) && !parseDsn(env.SENTRY_DSN)) warnings.push('SENTRY_DSN is set but is not a valid DSN — error reporting is off');
  if (production && !set(env.SENTRY_DSN)) warnings.push('SENTRY_DSN is not set — server errors are not reported anywhere');
  if (set(env.SMS_PROVIDER) && !readSmsConfig(env)) warnings.push(`SMS_PROVIDER is set but its settings are incomplete — SMS fallback is off`);
  if (isTrue(env.WHATSAPP_ENABLED)) {
    const missing = ['META_WA_ACCESS_TOKEN', 'META_WA_PHONE_NUMBER_ID', 'META_WA_APP_SECRET'].filter((k) => !set(env[k]));
    if (missing.length) warnings.push(`WHATSAPP_ENABLED=true but missing: ${missing.join(', ')}`);
  }
  if (production && !set(env.SMTP_HOST)) warnings.push('SMTP_HOST is not set — e-mails (password reset, invoices) are not sent');
  if (production && set(env.REVIEW_LOGIN_PHONES)) warnings.push('REVIEW_LOGIN_PHONES is set — store-review sign-in is ON');
  // Warning only: a bad key must not stop the API, it just keeps admin two-factor enrolment refused.
  if (set(env.TOTP_ENCRYPTION_KEY) && !readTotpKey(env)) {
    warnings.push('TOTP_ENCRYPTION_KEY is set but is not 32 bytes (64 hex chars or base64) — admin two-factor enrolment is refused');
  }

  return { errors, warnings };
}

/** ConfigModule `validate` hook: logs the list and throws when anything is fatal. */
export function validateEnvOrThrow(config: Record<string, unknown>): Record<string, unknown> {
  // ConfigModule passes .env values merged with process.env (process.env wins).
  const env = { ...(config as NodeJS.ProcessEnv), ...process.env };
  const { errors, warnings } = validateEnv(env);
  for (const w of warnings) console.warn(`[env] WARNING: ${w}`);
  if (errors.length) {
    const list = errors.map((e) => `  - ${e}`).join('\n');
    console.error(`[env] Refusing to start: ${errors.length} environment problem(s):\n${list}\n(see backend/.env.example and docs/OPERATIONS.md)`);
    throw new Error(`Invalid environment:\n${list}`);
  }
  return config;
}
