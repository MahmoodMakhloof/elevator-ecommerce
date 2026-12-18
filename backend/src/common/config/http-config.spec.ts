import { DEFAULT_JSON_BODY_LIMIT, isCorsOriginAllowed, jsonBodyLimit, resolveCorsOrigins } from './http-config';

describe('http config', () => {
  it('CORS: explicit list, CORS_ORIGIN fallback, "*" mode', () => {
    expect(resolveCorsOrigins({ CORS_ORIGINS: 'https://montralift.com, https://admin.montralift.com' } as any)).toEqual({
      allowAll: false,
      origins: ['https://montralift.com', 'https://admin.montralift.com'],
    });
    expect(resolveCorsOrigins({ CORS_ORIGIN: 'https://a.example' } as any).origins).toEqual(['https://a.example']);
    expect(resolveCorsOrigins({ CORS_ORIGINS: '*' } as any)).toEqual({ allowAll: true, origins: [] });
  });

  it('CORS: disallowed or missing origin is refused without throwing', () => {
    const s = resolveCorsOrigins({ CORS_ORIGINS: 'https://montralift.com' } as any);
    expect(isCorsOriginAllowed('https://montralift.com', s)).toBe(true);
    expect(isCorsOriginAllowed('https://evil.example', s)).toBe(false);
    expect(isCorsOriginAllowed(undefined, s)).toBe(false);
    const all = resolveCorsOrigins({ CORS_ORIGINS: '*' } as any);
    expect(isCorsOriginAllowed('https://evil.example', all)).toBe(true);
  });

  it('CORS: localhost twins and dev defaults', () => {
    expect(resolveCorsOrigins({ CORS_ORIGINS: 'http://localhost:3001' } as any).origins).toEqual(['http://localhost:3001', 'http://127.0.0.1:3001']);
    const dev = resolveCorsOrigins({} as any);
    expect(dev.allowAll).toBe(false);
    expect(dev.origins).toContain('http://localhost:3000');
  });

  it('JSON body limit: body-parser default unless set', () => {
    expect(jsonBodyLimit({} as any)).toBe(DEFAULT_JSON_BODY_LIMIT);
    expect(jsonBodyLimit({ JSON_BODY_LIMIT: '1mb' } as any)).toBe('1mb');
  });
});
