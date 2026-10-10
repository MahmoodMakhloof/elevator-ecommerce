import { EventEmitter } from 'events';

/**
 * In-process stand-in for an ioredis client, for unit tests that need Redis to
 * fail at startup, come back, or drop mid-run. Use with
 * `jest.mock('ioredis', () => require('.../fake-ioredis').fakeIoredisModule())`.
 *
 * One shared `fakeRedisServer` plays the server: every client sees the same
 * keys (so two "instances" contend for one lock). Connection behaviour follows
 * ioredis where it matters here: a client whose `retryStrategy` returns null
 * gives up for good (status `end`), otherwise it reconnects when the server is
 * back. Commands sent while not `ready` reject. Expiry uses Date.now(), so jest
 * modern fake timers drive it.
 */
interface Entry {
  value: string;
  expiresAt: number | null;
}

class FakeRedisServer {
  up = true;
  readonly store = new Map<string, Entry>();
  readonly clients = new Set<FakeRedis>();

  reset(): void {
    this.up = true;
    this.store.clear();
    this.clients.clear();
  }

  /** The server goes away: every connected client drops. */
  stop(): void {
    this.up = false;
    for (const c of this.clients) c._drop();
  }

  /** The server is back: every client still retrying reconnects. */
  start(): void {
    this.up = true;
    for (const c of this.clients) c._tryReconnect();
  }

  get(key: string): Entry | undefined {
    const e = this.store.get(key);
    if (e && e.expiresAt !== null && e.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return e;
  }
}

export const fakeRedisServer = new FakeRedisServer();

type RetryStrategy = (times: number) => number | null | undefined;

export class FakeRedis extends EventEmitter {
  status: 'connecting' | 'ready' | 'reconnecting' | 'end' = 'connecting';
  readonly options: Record<string, any>;
  private attempts = 0;
  private manuallyClosed = false;

  constructor(urlOrOptions?: string | Record<string, any>, maybeOptions?: Record<string, any>) {
    super();
    this.options = typeof urlOrOptions === 'string' ? { url: urlOrOptions, ...(maybeOptions ?? {}) } : { ...(urlOrOptions ?? {}) };
    fakeRedisServer.clients.add(this);
    // ioredis connects asynchronously; a native promise keeps this independent of fake timers.
    void Promise.resolve().then(() => this._connect());
  }

  private _connect(): void {
    if (this.manuallyClosed || this.status === 'end') return;
    if (fakeRedisServer.up) {
      this.attempts = 0;
      this.status = 'ready';
      this.emit('connect');
      this.emit('ready');
    } else {
      this.emit('error', new Error('connect ECONNREFUSED'));
      this._afterClose();
    }
  }

  private _afterClose(): void {
    this.emit('close');
    if (this.manuallyClosed) {
      this.status = 'end';
      this.emit('end');
      return;
    }
    const strategy = this.options.retryStrategy as RetryStrategy | undefined;
    const delay = strategy ? strategy(++this.attempts) : Math.min(this.attempts * 50, 2000);
    if (typeof delay !== 'number') {
      this.status = 'end';
      this.emit('end');
      return;
    }
    this.status = 'reconnecting';
    this.emit('reconnecting', delay);
  }

  /** @internal server dropped the connection. */
  _drop(): void {
    if (this.status !== 'ready') return;
    this.emit('error', new Error('read ECONNRESET'));
    this._afterClose();
  }

  /** @internal server is back; a retrying client reconnects (the backoff delay is not simulated). */
  _tryReconnect(): void {
    if (this.status === 'reconnecting') this._connect();
  }

  private async exec<T>(fn: () => T): Promise<T> {
    if (this.status !== 'ready') {
      throw new Error(this.status === 'end' ? 'Connection is closed.' : "Stream isn't writeable and enableOfflineQueue options is false");
    }
    return fn();
  }

  // ── commands ──
  ping() {
    return this.exec(() => 'PONG');
  }

  get(key: string) {
    return this.exec(() => fakeRedisServer.get(key)?.value ?? null);
  }

  set(key: string, value: string, ...args: (string | number)[]) {
    return this.exec(() => {
      let px: number | null = null;
      let nx = false;
      for (let i = 0; i < args.length; i++) {
        const a = String(args[i]).toUpperCase();
        if (a === 'PX') px = Number(args[++i]);
        else if (a === 'NX') nx = true;
      }
      if (nx && fakeRedisServer.get(key)) return null;
      fakeRedisServer.store.set(key, { value: String(value), expiresAt: px === null ? null : Date.now() + px });
      return 'OK';
    });
  }

  psetex(key: string, ms: number, value: string) {
    return this.set(key, value, 'PX', ms);
  }

  del(key: string) {
    return this.exec(() => (fakeRedisServer.store.delete(key) ? 1 : 0));
  }

  exists(key: string) {
    return this.exec(() => (fakeRedisServer.get(key) ? 1 : 0));
  }

  incr(key: string) {
    return this.exec(() => {
      const e = fakeRedisServer.get(key);
      const next = (e ? parseInt(e.value, 10) : 0) + 1;
      fakeRedisServer.store.set(key, { value: String(next), expiresAt: e?.expiresAt ?? null });
      return next;
    });
  }

  pexpire(key: string, ms: number) {
    return this.exec(() => {
      const e = fakeRedisServer.get(key);
      if (!e) return 0;
      e.expiresAt = Date.now() + Number(ms);
      return 1;
    });
  }

  pttl(key: string) {
    return this.exec(() => {
      const e = fakeRedisServer.get(key);
      if (!e) return -2;
      return e.expiresAt === null ? -1 : e.expiresAt - Date.now();
    });
  }

  /**
   * Only the two compare-and-act scripts the app uses are understood:
   * compare-and-del and compare-and-pexpire, both keyed on an owner token.
   */
  eval(script: string, _numKeys: number, key: string, token: string, ms?: string | number) {
    return this.exec(() => {
      const e = fakeRedisServer.get(key);
      if (!e || e.value !== String(token)) return 0;
      if (/pexpire/i.test(script)) {
        e.expiresAt = Date.now() + Number(ms);
        return 1;
      }
      if (/"del"/.test(script)) {
        fakeRedisServer.store.delete(key);
        return 1;
      }
      throw new Error(`FakeRedis: unsupported script ${script}`);
    });
  }

  pipeline() {
    const ops: (() => Promise<unknown>)[] = [];
    const p = {
      exists: (k: string) => (ops.push(() => this.exists(k)), p),
      incr: (k: string) => (ops.push(() => this.incr(k)), p),
      pttl: (k: string) => (ops.push(() => this.pttl(k)), p),
      exec: async () => {
        if (this.status !== 'ready') throw new Error("Stream isn't writeable and enableOfflineQueue options is false");
        const out: [Error | null, unknown][] = [];
        for (const op of ops) out.push([null, await op()]);
        return out;
      },
    };
    return p;
  }

  async quit() {
    this.disconnect();
    return 'OK';
  }

  disconnect() {
    this.manuallyClosed = true;
    fakeRedisServer.clients.delete(this);
    if (this.status !== 'end') {
      this.status = 'end';
      this.emit('close');
      this.emit('end');
    }
  }
}

/** Module shape for `jest.mock('ioredis', ...)`: `import Redis from 'ioredis'` resolves to FakeRedis. */
export function fakeIoredisModule() {
  return { __esModule: true, default: FakeRedis, Redis: FakeRedis };
}

/** Let pending connect/reconnect microtasks and promise chains settle. */
export async function flushRedis(rounds = 5): Promise<void> {
  for (let i = 0; i < rounds; i++) await Promise.resolve();
}
