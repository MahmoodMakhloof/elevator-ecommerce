import { LoginLockoutService } from './login-lockout.service';

describe('LoginLockoutService (in-memory)', () => {
  const prev = process.env.THROTTLE_STORAGE;
  let service: LoginLockoutService;
  const IP = '203.0.113.7';
  const OTHER_IP = '198.51.100.9';

  beforeEach(() => {
    process.env.THROTTLE_STORAGE = 'memory';
    service = new LoginLockoutService();
  });
  afterAll(() => {
    process.env.THROTTLE_STORAGE = prev;
  });

  const fail = async (email: string, ip: string, times: number) => {
    for (let i = 0; i < times; i++) await service.recordFailure(email, ip);
  };

  it('locks an account on one IP after 10 failures and not before', async () => {
    await fail('victim@example.com', IP, 9);
    expect(await service.isLocked('victim@example.com', IP)).toBe(false);

    await service.recordFailure('victim@example.com', IP);
    expect(await service.isLocked('victim@example.com', IP)).toBe(true);
  });

  it('a stranger guessing from one IP cannot lock the owner out from another', async () => {
    // Keyed on email alone, anyone could lock admin@ out for 15 minutes.
    await fail('admin@example.com', IP, 10);
    expect(await service.isLocked('admin@example.com', IP)).toBe(true);
    expect(await service.isLocked('admin@example.com', OTHER_IP)).toBe(false);
  });

  it('still locks the account everywhere after 50 failures spread across many IPs', async () => {
    for (let i = 0; i < 49; i++) await service.recordFailure('victim@example.com', `10.0.${i}.1`);
    expect(await service.isLocked('victim@example.com', OTHER_IP)).toBe(false);
    await service.recordFailure('victim@example.com', '10.9.9.9');
    expect(await service.isLocked('victim@example.com', OTHER_IP)).toBe(true);
  });

  it('keys by normalised email, independently of other accounts', async () => {
    await fail(' Victim@Example.com ', IP, 10);
    expect(await service.isLocked('victim@example.com', IP)).toBe(true);
    expect(await service.isLocked('other@example.com', IP)).toBe(false);
  });

  it('a successful login resets the failure count', async () => {
    await fail('a@b.com', IP, 9);
    await service.reset('a@b.com', IP);
    await service.recordFailure('a@b.com', IP);
    expect(await service.isLocked('a@b.com', IP)).toBe(false);
  });

  it('the lock expires after the lock duration', async () => {
    jest.useFakeTimers({ now: Date.now() });
    try {
      await fail('a@b.com', IP, 10);
      expect(await service.isLocked('a@b.com', IP)).toBe(true);
      jest.setSystemTime(Date.now() + 15 * 60 * 1000 + 1);
      expect(await service.isLocked('a@b.com', IP)).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('drops expired in-memory entries instead of growing forever', async () => {
    jest.useFakeTimers({ now: Date.now() });
    try {
      for (let i = 0; i < 50; i++) await service.recordFailure(`u${i}@x.com`, IP);
      jest.setSystemTime(Date.now() + 60 * 60 * 1000);
      service.pruneExpired();
      expect(service.trackedEntries()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
