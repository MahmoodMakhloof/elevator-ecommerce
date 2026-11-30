import {
  LiteReporter,
  SendGate,
  buildEnvelope,
  buildEvent,
  fingerprintOf,
  newEventId,
  parseDsn,
  parseStack,
  scrubHeaders,
  scrubString,
  scrubUrl,
  scrubValue,
} from './sentry-lite';

describe('sentry-lite', () => {
  const DSN = 'https://abc123@o42.ingest.sentry.io/4507';

  describe('parseDsn', () => {
    it('reads key, host and project, and builds the envelope URL with query auth', () => {
      const d = parseDsn(DSN)!;
      expect(d).toMatchObject({ protocol: 'https', publicKey: 'abc123', host: 'o42.ingest.sentry.io', pathPrefix: '', projectId: '4507' });
      expect(d.publicDsn).toBe(DSN);
      expect(d.envelopeUrl).toBe(
        'https://o42.ingest.sentry.io/api/4507/envelope/?sentry_version=7&sentry_key=abc123&sentry_client=montra.sentry-lite%2F1.0.0',
      );
    });

    it('keeps a port and a path prefix, and drops the legacy secret', () => {
      const d = parseDsn(' http://pub:sekret@sentry.local:9000/self/hosted/12/ ')!;
      expect(d).toMatchObject({ protocol: 'http', publicKey: 'pub', host: 'sentry.local:9000', pathPrefix: '/self/hosted', projectId: '12' });
      expect(d.publicDsn).toBe('http://pub@sentry.local:9000/self/hosted/12');
      expect(d.envelopeUrl.startsWith('http://sentry.local:9000/self/hosted/api/12/envelope/?')).toBe(true);
      expect(d.envelopeUrl).not.toContain('sekret');
    });

    it('returns null for anything that is not a DSN (reporting stays off)', () => {
      for (const bad of [undefined, null, '', '   ', 'not a dsn', 'https://sentry.io/123', 'ftp://k@h/1', 'https://k@host/abc', 'https://k@host']) {
        expect(parseDsn(bad as any)).toBeNull();
      }
    });
  });

  describe('scrubbing', () => {
    it('removes phones (any format, Arabic-Indic digits), e-mails and chat ids', () => {
      const s = scrubString('call +20 101 234 5678 or 01012345678 / ٠١٠١٢٣٤٥٦٧٨, wa 201012345678@c.us, mail a.b@x.co');
      expect(s).not.toMatch(/\d{7,}/);
      expect(s).not.toContain('5678');
      expect(s).not.toContain('a.b@x.co');
      expect(s).not.toContain('٤٥٦٧٨');
      expect(s).toContain('[phone]');
      expect(s).toContain('[email]');
    });

    it('removes bearer tokens, JWTs, Expo push tokens and secret query parameters', () => {
      const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.c2lnbmF0dXJlX2hlcmU';
      const s = scrubString(
        `Authorization: Bearer abc.def-ghi jwt=${jwt} ExponentPushToken[xyz123] https://x.test/a?token=T0P&code=123456&page=2#t=handover`,
      );
      expect(s).not.toContain('abc.def-ghi');
      expect(s).not.toContain(jwt);
      expect(s).not.toContain('xyz123');
      expect(s).not.toContain('T0P');
      expect(s).not.toContain('123456');
      expect(s).not.toContain('handover');
      expect(s).toContain('page=2');
    });

    it('leaves ordinary text alone: dates, ids, ports, amounts', () => {
      const text = 'order 2026-11-30 PR-AB12CD at localhost:4422 took 1500ms, 85000 EGP, uuid 550e8400-e29b-41d4-a716-446655440000';
      expect(scrubString(text)).toBe(text);
    });

    it('drops the URL fragment (hand-over tokens) and secrets in the query', () => {
      expect(scrubUrl('https://montralift.com/studio?x=1&access_token=abc#t=SECRET')).toBe(
        'https://montralift.com/studio?x=1&access_token=[Filtered]',
      );
    });

    it('filters sensitive keys at any depth and scrubs every string', () => {
      const out = scrubValue({
        orderId: 'o1',
        countryCode: 'EG',
        user: { loginPhone: '+201012345678', email: 'x@y.com', name: 'call 01012345678' },
        headers: { authorization: 'Bearer t', cookie: 'montra_session=abc' },
        password: 'p',
        otp: '123456',
        code: '123456',
        list: [{ token: 't' }, 'ok'],
        fn: () => 1,
      }) as any;
      expect(out.orderId).toBe('o1');
      expect(out.countryCode).toBe('EG');
      expect(out.user.loginPhone).toBe('[Filtered]');
      expect(out.user.email).toBe('[Filtered]');
      expect(out.user.name).toBe('call [phone]');
      expect(out.headers.authorization).toBe('[Filtered]');
      expect(out.headers.cookie).toBe('[Filtered]');
      expect(out.password).toBe('[Filtered]');
      expect(out.otp).toBe('[Filtered]');
      expect(out.code).toBe('[Filtered]');
      expect(out.list[0].token).toBe('[Filtered]');
      expect(out.fn).toBeUndefined();
    });

    it('stops at depth 6 and never loops on cycles', () => {
      const a: any = { n: 1 };
      a.self = a;
      const out = JSON.stringify(scrubValue(a));
      expect(out).toContain('[depth]');
    });

    it('keeps only harmless request headers', () => {
      expect(
        scrubHeaders({
          Authorization: 'Bearer x',
          Cookie: 'montra_session=1',
          'set-cookie': ['a=b'],
          'X-Montra-App': 'client',
          'user-agent': 'UA',
          referer: 'https://montralift.com/quote/track#t=secret',
          'x-forwarded-for': '1.2.3.4',
        }),
      ).toEqual({ 'x-montra-app': 'client', 'user-agent': 'UA', referer: 'https://montralift.com/quote/track' });
    });
  });

  describe('parseStack', () => {
    it('parses V8 frames, oldest call first, marking node_modules as not in-app', () => {
      const frames = parseStack(
        [
          'Error: boom',
          '    at OpenMarketService.createRequest (/app/dist/open-market/open-market.service.js:120:15)',
          '    at async Promise.all (index 0)',
          '    at /app/node_modules/@nestjs/core/router/router-execution-context.js:46:28',
        ].join('\n'),
      );
      expect(frames).toEqual([
        { function: '?', filename: '/app/node_modules/@nestjs/core/router/router-execution-context.js', lineno: 46, colno: 28, in_app: false },
        { function: 'OpenMarketService.createRequest', filename: '/app/dist/open-market/open-market.service.js', lineno: 120, colno: 15, in_app: true },
      ]);
    });

    it('parses JavaScriptCore / Hermes frames', () => {
      const frames = parseStack('render@http://localhost:8081/index.bundle:10:20\nat anonymous (address at index.android.bundle:1:2345)');
      expect(frames).toEqual([
        { function: 'anonymous', filename: 'index.android.bundle', lineno: 1, colno: 2345, in_app: true },
        { function: 'render', filename: 'http://localhost:8081/index.bundle', lineno: 10, colno: 20, in_app: true },
      ]);
    });

    it('returns nothing for a missing stack', () => {
      expect(parseStack(undefined)).toEqual([]);
      expect(parseStack(42)).toEqual([]);
    });
  });

  describe('events and envelopes', () => {
    const base = { platform: 'node', environment: 'test', release: 'abc123', serverName: 'api-1' };
    const NOW = Date.parse('2026-11-30T12:00:00Z');

    it('makes 32-hex event ids', () => {
      for (let i = 0; i < 20; i++) expect(newEventId()).toMatch(/^[0-9a-f]{32}$/);
      expect(newEventId()).not.toBe(newEventId());
    });

    it('builds an exception event with scrubbed message, tags, request and the cause chain', () => {
      const cause = new Error('db said no for 01012345678');
      const err = Object.assign(new Error('order failed'), { cause });
      err.name = 'OrderError';
      const ev = buildEvent(
        base,
        {
          error: err,
          mechanism: 'nest.exception-filter',
          tags: { status: 500, skip: undefined },
          request: { method: 'POST', url: '/api/v1/orders?token=abc', headers: { authorization: 'Bearer x', 'user-agent': 'UA' } },
          extra: { phone: '+201012345678', note: 'ok' },
        },
        NOW,
      );
      expect(ev).toMatchObject({
        timestamp: NOW / 1000,
        platform: 'node',
        level: 'error',
        environment: 'test',
        release: 'abc123',
        server_name: 'api-1',
        tags: { status: '500' },
        extra: { phone: '[Filtered]', note: 'ok' },
        request: { method: 'POST', url: '/api/v1/orders?token=[Filtered]', headers: { 'user-agent': 'UA' } },
        sdk: { name: 'montra.sentry-lite', version: '1.0.0' },
      });
      const values = ev.exception!.values;
      expect(values.map((v) => v.type)).toEqual(['Error', 'OrderError']);
      expect(values[0].value).toBe('db said no for [phone]');
      expect(values[1].mechanism).toEqual({ type: 'nest.exception-filter', handled: true });
      expect(values[1].stacktrace!.frames.length).toBeGreaterThan(0);
    });

    it('describes non-Error throwables', () => {
      const ev = buildEvent(base, { error: { reason: 'x', phone: '01012345678' }, handled: false });
      expect(ev.exception!.values[0]).toMatchObject({ type: 'Error', value: '{"reason":"x","phone":"[Filtered]"}', mechanism: { type: 'generic', handled: false } });
      expect(buildEvent(base, { error: 'plain string' }).exception!.values[0].value).toBe('plain string');
    });

    it('writes a three-line envelope whose header names the event and the public DSN', () => {
      const dsn = parseDsn('https://k:secret@sentry.example.com/7')!;
      const ev = buildEvent(base, { message: 'hello', level: 'warning' }, NOW);
      const env = buildEnvelope(ev, dsn, NOW);
      expect(env.endsWith('\n')).toBe(true);
      const lines = env.trimEnd().split('\n');
      expect(lines).toHaveLength(3);
      expect(JSON.parse(lines[0])).toEqual({
        event_id: ev.event_id,
        sent_at: '2026-11-30T12:00:00.000Z',
        dsn: 'https://k@sentry.example.com/7',
        sdk: { name: 'montra.sentry-lite', version: '1.0.0' },
      });
      expect(JSON.parse(lines[1])).toEqual({ type: 'event', content_type: 'application/json' });
      expect(JSON.parse(lines[2])).toMatchObject({ event_id: ev.event_id, level: 'warning', message: { formatted: 'hello' } });
      expect(env).not.toContain('secret');
    });

    it('fingerprints by level, type, message and top frame', () => {
      const a = buildEvent(base, { message: 'x' });
      const b = buildEvent(base, { message: 'x' });
      const c = buildEvent(base, { message: 'y' });
      expect(fingerprintOf(a)).toBe(fingerprintOf(b));
      expect(fingerprintOf(a)).not.toBe(fingerprintOf(c));
    });
  });

  describe('SendGate', () => {
    it('drops repeats within the window and caps the rate per minute', () => {
      const g = new SendGate(3, 10_000);
      const t = 1_000_000;
      expect(g.allow('a', t)).toBe(true);
      expect(g.allow('a', t + 1)).toBe(false);
      expect(g.allow('b', t + 2)).toBe(true);
      expect(g.allow('c', t + 3)).toBe(true);
      expect(g.allow('d', t + 4)).toBe(false); // 3 a minute
      expect(g.allow('a', t + 10_001)).toBe(false); // window passed, but the minute is still full
      expect(g.allow('a', t + 60_001)).toBe(true);
    });
  });

  describe('LiteReporter', () => {
    const make = (over: Record<string, unknown> = {}) => {
      const sent: Array<{ url: string; body: string }> = [];
      const transport = jest.fn(async (url: string, body: string) => {
        sent.push({ url, body });
      });
      const r = new LiteReporter({ dsn: DSN, platform: 'node', transport, ...over } as any);
      return { r, sent, transport };
    };

    it('is a no-op without a DSN', () => {
      const transport = jest.fn();
      const r = new LiteReporter({ dsn: undefined, platform: 'node', transport });
      expect(r.enabled).toBe(false);
      expect(r.captureException(new Error('x'))).toBeNull();
      expect(r.captureMessage('x')).toBeNull();
      expect(transport).not.toHaveBeenCalled();
    });

    it('posts one envelope per error, reports the same error object once', async () => {
      const { r, sent } = make();
      const err = new Error('boom');
      const id = r.captureException(err, { tags: { k: 'v' } });
      expect(id).toMatch(/^[0-9a-f]{32}$/);
      expect(r.captureException(err)).toBeNull();
      await expect(r.flush(100)).resolves.toBe(true);
      expect(sent).toHaveLength(1);
      expect(sent[0].url).toBe(parseDsn(DSN)!.envelopeUrl);
      const event = JSON.parse(sent[0].body.trimEnd().split('\n')[2]);
      expect(event.event_id).toBe(id);
      expect(event.tags).toEqual({ k: 'v' });
    });

    it('swallows transport failures (sync throw or rejection)', async () => {
      const { r } = make({
        transport: () => {
          throw new Error('offline');
        },
      });
      expect(r.captureException(new Error('a'))).toMatch(/^[0-9a-f]{32}$/);
      const { r: r2 } = make({ transport: () => Promise.reject(new Error('503')) });
      expect(r2.captureException(new Error('b'))).toMatch(/^[0-9a-f]{32}$/);
      await expect(r.flush(100)).resolves.toBe(true);
      await expect(r2.flush(100)).resolves.toBe(true);
    });

    it('lets beforeSend drop an event and honours maxPerMinute', async () => {
      const { r, transport } = make({ beforeSend: () => null });
      expect(r.captureMessage('dropped')).toBeNull();
      expect(transport).not.toHaveBeenCalled();

      const { r: limited, transport: t2 } = make({ maxPerMinute: 2 });
      limited.captureMessage('one');
      limited.captureMessage('two');
      expect(limited.captureMessage('three')).toBeNull();
      expect(t2).toHaveBeenCalledTimes(2);
    });

    it('flush gives up after the timeout', async () => {
      const { r } = make({ transport: () => new Promise(() => undefined) });
      r.captureMessage('hangs');
      await expect(r.flush(20)).resolves.toBe(false);
    });
  });
});
