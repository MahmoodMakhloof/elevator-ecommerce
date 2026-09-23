import { emitNotificationCreated, onNotificationCreated } from './notification-events';

describe('notification-events', () => {
  const n = { id: 'n1', traderId: 't1', title: 'T', message: 'M' };

  it('delivers created notifications to every listener until unsubscribed', () => {
    const a = jest.fn();
    const b = jest.fn();
    const offA = onNotificationCreated(a);
    const offB = onNotificationCreated(b);
    emitNotificationCreated(n);
    expect(a).toHaveBeenCalledWith(n);
    expect(b).toHaveBeenCalledWith(n);
    offA();
    emitNotificationCreated(n);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
    offB();
  });

  it('never throws when a listener throws synchronously', () => {
    const off = onNotificationCreated(() => {
      throw new Error('boom');
    });
    expect(() => emitNotificationCreated(n)).not.toThrow();
    off();
  });

  it('swallows a listener rejection (no unhandled rejection)', async () => {
    const off = onNotificationCreated(() => Promise.reject(new Error('async boom')));
    expect(() => emitNotificationCreated(n)).not.toThrow();
    await new Promise((r) => setImmediate(r));
    off();
  });

  it('ignores empty payloads (e.g. an un-mocked prisma create in a unit test)', () => {
    const l = jest.fn();
    const off = onNotificationCreated(l);
    emitNotificationCreated(undefined);
    emitNotificationCreated(null);
    expect(l).not.toHaveBeenCalled();
    off();
  });
});
