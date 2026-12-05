import { REVEAL_DEFAULT_LIMIT, REVEAL_DEFAULT_TTL_MS, revealThrottle } from './reveal-throttle';

describe('revealThrottle', () => {
  it('defaults to 30 per hour, named per surface', () => {
    expect(revealThrottle('market-reveal', {} as NodeJS.ProcessEnv)).toEqual({ limit: REVEAL_DEFAULT_LIMIT, ttl: REVEAL_DEFAULT_TTL_MS, name: 'market-reveal' });
  });
  it('reads the env overrides; ignores junk', () => {
    expect(revealThrottle('x', { REVEAL_RATE_LIMIT: '5', REVEAL_RATE_LIMIT_TTL_MS: '60000' } as NodeJS.ProcessEnv)).toEqual({ limit: 5, ttl: 60000, name: 'x' });
    expect(revealThrottle('x', { REVEAL_RATE_LIMIT: 'abc', REVEAL_RATE_LIMIT_TTL_MS: '-1' } as NodeJS.ProcessEnv)).toEqual({ limit: 30, ttl: 3_600_000, name: 'x' });
  });
});
