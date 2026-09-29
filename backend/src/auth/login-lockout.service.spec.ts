import { LoginLockoutService } from './login-lockout.service';

describe('LoginLockoutService (in-memory)', () => {
  const prev = process.env.THROTTLE_STORAGE;
  let service: LoginLockoutService;

  beforeEach(() => {
    process.env.THROTTLE_STORAGE = 'memory';
    service = new LoginLockoutService();
  });
  afterAll(() => {
    process.env.THROTTLE_STORAGE = prev;
  });

  it('locks an account after 10 failures and not before', async () => {
    for (let i = 0; i < 9; i++) await service.recordFailure('victim@example.com');
    expect(await service.isLocked('victim@example.com')).toBe(false);

    await service.recordFailure('victim@example.com');
    expect(await service.isLocked('victim@example.com')).toBe(true);
  });

  it('keys by normalised email, independently of other accounts', async () => {
    for (let i = 0; i < 10; i++) await service.recordFailure(' Victim@Example.com ');
    expect(await service.isLocked('victim@example.com')).toBe(true);
    expect(await service.isLocked('other@example.com')).toBe(false);
  });

  it('a successful login resets the failure count', async () => {
    for (let i = 0; i < 9; i++) await service.recordFailure('a@b.com');
    await service.reset('a@b.com');
    await service.recordFailure('a@b.com');
    expect(await service.isLocked('a@b.com')).toBe(false);
  });

  it('the lock expires after the lock duration', async () => {
    jest.useFakeTimers({ now: Date.now() });
    try {
      for (let i = 0; i < 10; i++) await service.recordFailure('a@b.com');
      expect(await service.isLocked('a@b.com')).toBe(true);
      jest.setSystemTime(Date.now() + 15 * 60 * 1000 + 1);
      expect(await service.isLocked('a@b.com')).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
