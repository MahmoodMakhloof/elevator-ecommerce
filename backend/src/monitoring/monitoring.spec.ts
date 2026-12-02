import { EventEmitter } from 'events';
import { LiteReporter } from './sentry-lite';
import {
  MonitoringLogger,
  createBackendReporter,
  getReporter,
  installProcessHooks,
  reportError,
  reportServerError,
  setReporter,
} from './monitoring';

const DSN = 'https://pub@sentry.example.com/1';

/** The events a fake transport received, decoded from their envelopes. */
function recording(env: Record<string, string> = { SENTRY_DSN: DSN, NODE_ENV: 'test' }) {
  const events: any[] = [];
  const transport = jest.fn(async (_url: string, body: string) => {
    events.push(JSON.parse(body.trimEnd().split('\n')[2]));
  });
  const reporter = createBackendReporter(env as any, transport);
  setReporter(reporter);
  return { events, transport, reporter };
}

describe('backend monitoring', () => {
  let original: LiteReporter;
  beforeEach(() => {
    original = getReporter();
  });
  afterEach(() => {
    setReporter(original);
  });

  it('is off without SENTRY_DSN', () => {
    const { transport, reporter } = recording({ NODE_ENV: 'production' });
    expect(reporter.enabled).toBe(false);
    expect(reportError(new Error('x'))).toBeNull();
    expect(reportServerError(new Error('x'), { method: 'GET', url: '/' }, 500)).toBeNull();
    expect(transport).not.toHaveBeenCalled();
  });

  it('reads environment, release and server name from the environment', async () => {
    const { events } = recording({ SENTRY_DSN: DSN, NODE_ENV: 'production', SENTRY_ENVIRONMENT: 'staging', SENTRY_RELEASE: 'sha1', SENTRY_SERVER_NAME: 'api-2' });
    reportError(new Error('x'));
    await getReporter().flush(100);
    expect(events[0]).toMatchObject({ platform: 'node', environment: 'staging', release: 'sha1', server_name: 'api-2' });
  });

  it('reports 5xx from the exception filter with a scrubbed request, never 4xx', async () => {
    const { events } = recording();
    expect(reportServerError(new Error('bad request'), { method: 'POST', url: '/x' }, 400)).toBeNull();
    const id = reportServerError(
      new Error('db down'),
      {
        method: 'POST',
        originalUrl: '/api/v1/auth/otp/verify?phone=%2B201012345678&code=123456',
        headers: { authorization: 'Bearer abc', cookie: 'montra_session=s', 'user-agent': 'okhttp' },
      },
      503,
    );
    expect(id).toBeTruthy();
    await getReporter().flush(100);
    expect(events).toHaveLength(1);
    const ev = events[0];
    expect(ev.tags).toEqual({ status: '503' });
    expect(ev.request.method).toBe('POST');
    expect(ev.request.headers).toEqual({ 'user-agent': 'okhttp' });
    expect(ev.request.url).not.toContain('123456');
    expect(ev.request.url).not.toContain('1012345678');
    expect(ev.request.url).toBe('/api/v1/auth/otp/verify?phone=[Filtered]&code=[Filtered]');
    expect(ev.exception.values[0]).toMatchObject({ type: 'Error', value: 'db down', mechanism: { type: 'nest.exception-filter', handled: true } });
    expect(JSON.stringify(ev)).not.toContain('Bearer abc');
    expect(JSON.stringify(ev)).not.toContain('montra_session');
  });

  describe('MonitoringLogger', () => {
    it('reports Logger.error lines (e.g. a failed scheduler step) as messages with their context', async () => {
      const { events } = recording();
      const logger = new MonitoringLogger(['error']);
      logger.error('open-market trader-whatsapp failed: template rejected for 201012345678@c.us', 'OpenMarketScheduler');
      await getReporter().flush(100);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ level: 'error', logger: 'OpenMarketScheduler', tags: { context: 'OpenMarketScheduler' } });
      expect(events[0].message.formatted).toMatch(/^open-market trader-whatsapp failed: template rejected for \[(phone|email)\]/);
      expect(events[0].message.formatted).not.toContain('1012345678');
    });

    it('turns (message, stack, context) into an exception with frames', async () => {
      const { events } = recording();
      const stack = 'Error: x\n    at Job.run (/app/dist/jobs/job.js:10:5)';
      new MonitoringLogger().error('job failed', stack, 'Jobs');
      await getReporter().flush(100);
      expect(events[0].exception.values[0]).toMatchObject({ type: 'JobsError', value: 'job failed' });
      expect(events[0].exception.values[0].stacktrace.frames[0]).toMatchObject({ function: 'Job.run', lineno: 10 });
    });

    it('leaves ExceptionFilter lines to the filter hook (no duplicate)', async () => {
      const { transport } = recording();
      new MonitoringLogger().error('GET /x -> 500', 'Error: y\n    at a (b.js:1:1)', 'ExceptionFilter');
      await getReporter().flush(100);
      expect(transport).not.toHaveBeenCalled();
    });

    it('does nothing extra when reporting is off', () => {
      const { transport } = recording({});
      new MonitoringLogger().error('x', 'Ctx');
      expect(transport).not.toHaveBeenCalled();
    });
  });

  describe('process hooks', () => {
    it('reports an unhandled rejection, then crashes exactly like Node does', async () => {
      const { events } = recording();
      const proc = new EventEmitter() as any;
      const ticks: Array<() => void> = [];
      proc.nextTick = (fn: () => void) => ticks.push(fn);
      expect(installProcessHooks(proc)).toBe(true);
      expect(installProcessHooks(proc)).toBe(false); // once

      const reason = new Error('nobody awaited me');
      proc.emit('unhandledRejection', reason, Promise.resolve());
      await getReporter().flush(100);
      await new Promise((r) => setTimeout(r, 0));
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ level: 'fatal' });
      expect(events[0].exception.values[0].mechanism).toEqual({ type: 'unhandledrejection', handled: false });
      expect(ticks).toHaveLength(1);
      expect(() => ticks[0]()).toThrow('nobody awaited me');

      // The re-thrown error reaches uncaughtExceptionMonitor: not reported twice.
      proc.emit('uncaughtExceptionMonitor', reason, 'uncaughtException');
      proc.emit('uncaughtExceptionMonitor', new Error('sync crash'), 'uncaughtException');
      await getReporter().flush(100);
      expect(events).toHaveLength(2);
      expect(events[1].exception.values[0]).toMatchObject({ value: 'sync crash', mechanism: { type: 'uncaughtexception', handled: false } });
    });
  });
});
