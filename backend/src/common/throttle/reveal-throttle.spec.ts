import { REVEAL_DEFAULT_LIMIT, REVEAL_DEFAULT_TTL_MS, REVEAL_LOOKUPS, revealThrottle } from './reveal-throttle';
import { UserThrottleGuard, UserThrottleRule } from './user-throttle.guard';

describe('revealThrottle', () => {
  it('defaults to 60 new reveals per hour, named per surface', () => {
    const r = revealThrottle('market-reveal', {} as NodeJS.ProcessEnv);
    expect(REVEAL_DEFAULT_LIMIT).toBe(60);
    expect({ limit: r.limit, ttl: r.ttl, name: r.name }).toEqual({ limit: 60, ttl: REVEAL_DEFAULT_TTL_MS, name: 'market-reveal' });
  });

  it('reads the env overrides; ignores junk and empty strings', () => {
    const r = revealThrottle('x', { REVEAL_RATE_LIMIT: '5', REVEAL_RATE_LIMIT_TTL_MS: '60000' } as NodeJS.ProcessEnv);
    expect({ limit: r.limit, ttl: r.ttl }).toEqual({ limit: 5, ttl: 60000 });
    const j = revealThrottle('x', { REVEAL_RATE_LIMIT: 'abc', REVEAL_RATE_LIMIT_TTL_MS: '-1' } as NodeJS.ProcessEnv);
    expect({ limit: j.limit, ttl: j.ttl }).toEqual({ limit: 60, ttl: 3_600_000 });
    const e = revealThrottle('x', { REVEAL_RATE_LIMIT: '', REVEAL_RATE_LIMIT_TTL_MS: '' } as NodeJS.ProcessEnv);
    expect({ limit: e.limit, ttl: e.ttl }).toEqual({ limit: 60, ttl: 3_600_000 });
  });

  it('every reveal bucket has an "already revealed" lookup', () => {
    for (const name of ['market-reveal', 'jobs-reveal', 'services-contact', 'used-reveal']) {
      expect(typeof revealThrottle(name, {} as NodeJS.ProcessEnv).skipIf).toBe('function');
    }
    expect(revealThrottle('other', {} as NodeJS.ProcessEnv).skipIf).toBeUndefined();
  });

  it('lookups query the unique reveal of this user for the route target', async () => {
    const calls: any[] = [];
    const found = (v: unknown) => jest.fn(async (a: any) => (calls.push(a.where), v));
    const db: any = {
      partOfferContactReveal: { findUnique: found({ id: 'x' }) },
      serviceContactReveal: { findUnique: found(null), findFirst: found({ id: 'y' }) },
      usedContactReveal: { findUnique: found(null) },
    };
    expect(await REVEAL_LOOKUPS['market-reveal'](db, 'u1', { offerId: 'o1' })).toBe(true);
    expect(calls.pop()).toEqual({ offerId_userId: { offerId: 'o1', userId: 'u1' } });
    expect(await REVEAL_LOOKUPS['jobs-reveal'](db, 'u1', { offerId: 'o2' })).toBe(false);
    expect(calls.pop()).toEqual({ userId_offerId: { userId: 'u1', offerId: 'o2' } });
    expect(await REVEAL_LOOKUPS['services-contact'](db, 'u1', { id: 'p1' })).toBe(true);
    expect(calls.pop()).toEqual({ userId: 'u1', providerId: 'p1', offerId: null });
    expect(await REVEAL_LOOKUPS['used-reveal'](db, 'u1', { id: 'l1' })).toBe(false);
    expect(calls.pop()).toEqual({ buyerUserId_listingId: { buyerUserId: 'u1', listingId: 'l1' } });
    expect(await REVEAL_LOOKUPS['used-reveal'](db, 'u1', { replyId: 'w1' })).toBe(false);
    expect(calls.pop()).toEqual({ buyerUserId_wantedReplyId: { buyerUserId: 'u1', wantedReplyId: 'w1' } });
  });
});

describe('UserThrottleGuard with the market reveal bucket', () => {
  function setup(rule: UserThrottleRule, revealed: boolean | 'error') {
    const hits = new Map<string, number>();
    const storage: any = {
      increment: jest.fn(async (key: string) => {
        const n = (hits.get(key) ?? 0) + 1;
        hits.set(key, n);
        return { totalHits: n, timeToExpire: 3600, isBlocked: false, timeToBlockExpire: 0 };
      }),
    };
    const reflector: any = { getAllAndOverride: () => rule };
    const prisma: any = {
      partOfferContactReveal: {
        findUnique: jest.fn(async () => {
          if (revealed === 'error') throw new Error('db down');
          return revealed ? { id: 'rv' } : null;
        }),
      },
    };
    const guard = new UserThrottleGuard(reflector, storage, prisma);
    const ctx = (offerId: string): any => ({
      getHandler: () => function contact() {},
      getClass: () => class MarketController {},
      switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' }, params: { offerId } }), getResponse: () => ({ header: () => undefined }) }),
    });
    return { guard, storage, ctx, hits };
  }

  it('a re-reveal of an offer already revealed is free (never counted, never blocked)', async () => {
    const s = setup({ ...revealThrottle('market-reveal', {} as NodeJS.ProcessEnv), limit: 1 }, true);
    for (let i = 0; i < 5; i++) expect(await s.guard.canActivate(s.ctx('o1'))).toBe(true);
    expect(s.storage.increment).toHaveBeenCalledTimes(0);
  });

  it('a new reveal spends the budget in the market-reveal bucket and is blocked past the limit', async () => {
    const s = setup({ ...revealThrottle('market-reveal', {} as NodeJS.ProcessEnv), limit: 2 }, false);
    expect(await s.guard.canActivate(s.ctx('o1'))).toBe(true);
    expect(await s.guard.canActivate(s.ctx('o2'))).toBe(true);
    await expect(s.guard.canActivate(s.ctx('o3'))).rejects.toThrow('Too many requests');
    expect([...s.hits.keys()]).toEqual(['user:market-reveal:u:u1']);
  });

  it('a lookup error counts the request (fail closed)', async () => {
    const s = setup(revealThrottle('market-reveal', {} as NodeJS.ProcessEnv), 'error');
    expect(await s.guard.canActivate(s.ctx('o1'))).toBe(true);
    expect(s.storage.increment).toHaveBeenCalledTimes(1);
  });
});
