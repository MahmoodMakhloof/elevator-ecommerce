import { PRODUCTION_OVERRIDE_FLAG, productionSeedRefusal } from '../prisma/seed-guard';

describe('productionSeedRefusal (destructive / known-password seeds)', () => {
  const local = 'mysql://root:pw@127.0.0.1:3306/elevator_dev';

  it('refuses in production', () => {
    expect(productionSeedRefusal({ NODE_ENV: 'production', DATABASE_URL: local }, [])).toMatch(
      /production/,
    );
  });

  it('refuses a remote database host outside tests', () => {
    expect(
      productionSeedRefusal(
        { NODE_ENV: 'development', DATABASE_URL: 'mysql://u:p@db.example.com:3306/x' },
        [],
      ),
    ).toMatch(/non-local/);
  });

  it('allows local dev, the compose mysql service and the e2e test DB', () => {
    expect(productionSeedRefusal({ NODE_ENV: 'development', DATABASE_URL: local }, [])).toBeNull();
    expect(
      productionSeedRefusal({ DATABASE_URL: 'mysql://u:p@mysql:3306/elevator_dev' }, []),
    ).toBeNull();
    expect(
      productionSeedRefusal(
        { NODE_ENV: 'test', DATABASE_URL: 'mysql://root:testroot@10.0.0.9:3307/montra_test' },
        [],
      ),
    ).toBeNull();
  });

  it('the explicit flag overrides', () => {
    expect(
      productionSeedRefusal({ NODE_ENV: 'production' }, ['node', 'seed.js', PRODUCTION_OVERRIDE_FLAG]),
    ).toBeNull();
  });
});

describe('well-known seed passwords (SEC-7)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { isWellKnownSeedPassword, assertNoDefaultPasswordsInProduction } = require('../prisma/seed-guard');

  it('flags the passwords that appear in the repo, case-insensitively', () => {
    for (const p of ['admin123', 'Admin@123', 'TRADER123', 'customer123', 'cabin123', 'Password123!']) {
      expect(isWellKnownSeedPassword(p)).toBe(true);
    }
    expect(isWellKnownSeedPassword('k9#Tz-unique-long-secret')).toBe(false);
    expect(isWellKnownSeedPassword(undefined)).toBe(false);
  });

  it('exits in production even though the override flag exists', () => {
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const err = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    assertNoDefaultPasswordsInProduction('seed.ts', { NODE_ENV: 'production' });
    expect(exit).toHaveBeenCalledWith(1);
    exit.mockClear();
    assertNoDefaultPasswordsInProduction('seed.ts', { NODE_ENV: 'development' });
    expect(exit).not.toHaveBeenCalled();
    exit.mockRestore();
    err.mockRestore();
  });
});
