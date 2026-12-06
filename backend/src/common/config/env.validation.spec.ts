import { validateEnv, validateEnvOrThrow } from './env.validation';

const SECRET = 'x'.repeat(40);
const base = { DATABASE_URL: 'mysql://u:p@db:3306/montra', JWT_SECRET: SECRET } as NodeJS.ProcessEnv;
const prod = {
  ...base,
  NODE_ENV: 'production',
  CORS_ORIGINS: 'https://montralift.com,https://admin.montralift.com',
  SENTRY_DSN: 'https://abc123@o1.ingest.sentry.io/42',
  SMTP_HOST: 'smtp.example.com',
} as NodeJS.ProcessEnv;

describe('env validation', () => {
  it('a complete production env passes with no warnings', () => {
    expect(validateEnv(prod)).toEqual({ errors: [], warnings: [] });
  });

  it('lists every core problem at once (names only, never values)', () => {
    const r = validateEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgres://secret@x/y', JWT_SECRET: 'short', PORT: 'abc', RATE_LIMIT_LIMIT: '0' } as any);
    expect(r.errors).toEqual([
      'DATABASE_URL must be a mysql:// URL',
      'JWT_SECRET must be set and at least 32 characters',
      'PORT must be a positive whole number',
      'RATE_LIMIT_LIMIT must be a positive whole number',
      'CORS_ORIGINS is not set (production needs the exact site origins, comma-separated)',
    ]);
    expect(r.errors.join(' ')).not.toContain('secret@x');
  });

  it('CORS: "*" refused in production, allowed elsewhere; bad entries only warn', () => {
    expect(validateEnv({ ...prod, CORS_ORIGINS: '*' }).errors[0]).toContain('not allowed in production');
    expect(validateEnv({ ...base, CORS_ORIGINS: '*' }).errors).toEqual([]);
    const r = validateEnv({ ...prod, CORS_ORIGINS: 'https://montralift.com/,montralift.com' });
    expect(r.errors).toEqual([]);
    expect(r.warnings[0]).toContain('2 entries');
    // CORS_ORIGIN (singular) is still read.
    expect(validateEnv({ ...prod, CORS_ORIGINS: undefined, CORS_ORIGIN: 'https://montralift.com' }).errors).toEqual([]);
  });

  it('storage s3 needs all its variables', () => {
    const r = validateEnv({ ...base, STORAGE_DRIVER: 's3', S3_ENDPOINT: 'https://r2', S3_ACCESS_KEY_ID: 'a' });
    expect(r.errors).toEqual(['STORAGE_DRIVER=s3 but missing: S3_SECRET_ACCESS_KEY, S3_PUBLIC_BUCKET, S3_PRIVATE_BUCKET, STORAGE_PUBLIC_URL']);
  });

  it('JSON_BODY_LIMIT format', () => {
    expect(validateEnv({ ...base, JSON_BODY_LIMIT: '1mb' }).errors).toEqual([]);
    expect(validateEnv({ ...base, JSON_BODY_LIMIT: '512000' }).errors).toEqual([]);
    expect(validateEnv({ ...base, JSON_BODY_LIMIT: 'lots' }).errors).toHaveLength(1);
  });

  it('optional integrations only warn', () => {
    const r = validateEnv({ ...prod, SENTRY_DSN: 'not a dsn', SMS_PROVIDER: 'twilio', WHATSAPP_ENABLED: 'true', SMTP_HOST: '' });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(4);
    expect(r.warnings.join('\n')).toContain('META_WA_ACCESS_TOKEN');
  });

  it('empty strings (compose `${VAR:-}` pass-through) count as unset, never as errors', () => {
    const empty = {
      REVEAL_RATE_LIMIT: '',
      REVEAL_RATE_LIMIT_TTL_MS: '',
      JSON_BODY_LIMIT: '',
      LOG_FORMAT: '',
      SENTRY_DSN: '',
      SENTRY_ENVIRONMENT: '',
      SENTRY_RELEASE: '',
      SENTRY_MAX_EVENTS_PER_MINUTE: '',
      SMTP_HOST: '',
      SMTP_PORT: '',
      SMTP_SECURE: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      MAIL_FROM: '',
      READINESS_STORAGE_REQUIRED: '',
      STORAGE_DRIVER: '',
    };
    expect(validateEnv({ ...base, ...empty }).errors).toEqual([]);
    const r = validateEnv({ ...prod, ...empty });
    expect(r.errors).toEqual([]);
    // Only the "not set in production" warnings, exactly as if the keys were absent.
    expect(r.warnings).toEqual(validateEnv({ ...prod, SENTRY_DSN: undefined, SMTP_HOST: undefined }).warnings);
  });

  it('validateEnvOrThrow throws with the list, returns the config otherwise', () => {
    const saved = { ...process.env };
    const err = console.error;
    const warn = console.warn;
    console.error = () => undefined;
    console.warn = () => undefined;
    try {
      for (const k of ['DATABASE_URL', 'JWT_SECRET', 'NODE_ENV', 'CORS_ORIGINS', 'CORS_ORIGIN', 'PORT', 'STORAGE_DRIVER']) delete process.env[k];
      expect(() => validateEnvOrThrow({})).toThrow('DATABASE_URL is not set');
      const cfg = { ...base };
      expect(validateEnvOrThrow(cfg)).toBe(cfg);
    } finally {
      process.env = saved;
      console.error = err;
      console.warn = warn;
    }
  });
});
