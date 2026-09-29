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
