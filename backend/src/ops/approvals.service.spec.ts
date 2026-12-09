import { ApprovalsService } from './approvals.service';
import { OPS_INBOX_SOURCES } from '../admin/ops-inbox.service';

function prisma(counts: Record<string, number> = {}, existingDigest = false) {
  const p: any = {
    systemSetting: { findMany: jest.fn(async () => []) },
    approvalAssignment: {
      findMany: jest.fn(async () => [{ source: 'walletWithdrawals', adminId: 'a1' }]),
      upsert: jest.fn(async () => ({})),
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
    user: {
      findMany: jest.fn(async () => [{ id: 'a1', name: 'Admin', role: 'ADMIN' }]),
      findFirst: jest.fn(async ({ where }: any) => (where.id === 'a1' ? { id: 'a1' } : null)),
    },
    notification: { findFirst: jest.fn(async () => (existingDigest ? { id: 'n0' } : null)), create: jest.fn(async () => ({ id: 'n1' })) },
  };
  for (const s of OPS_INBOX_SOURCES) {
    p[s.model] = {
      count: jest.fn(async () => counts[s.key] ?? 0),
      findFirst: jest.fn(async () => (counts[s.key] ? { [s.ageField]: new Date('2026-12-08T00:00:00Z') } : null)),
    };
  }
  return p;
}

const lock = { withLock: jest.fn() } as any;
const AT_10_CAIRO = new Date('2026-12-10T08:00:00Z');

describe('ApprovalsService', () => {
  it('adds the deadline flag and the queue owner', async () => {
    const svc = new ApprovalsService(prisma({ walletWithdrawals: 2 }), lock);
    const o = await svc.overview(AT_10_CAIRO);
    const w = o.items.find((i: any) => i.key === 'walletWithdrawals')!;
    expect(w.count).toBe(2);
    expect(w.overdue).toBe(true);
    expect(w.ownerId).toBe('a1');
    expect(o.slaHours).toBe(24);
  });

  it('only assigns known queues to admins', async () => {
    const p = prisma();
    const svc = new ApprovalsService(p, lock);
    await expect(svc.setOwner('walletWithdrawals', 'a1')).resolves.toEqual({ source: 'walletWithdrawals', ownerId: 'a1' });
    let err: unknown = null;
    try {
      await svc.setOwner('nope', 'a1');
    } catch (e) {
      err = e;
    }
    expect(err).toBeTruthy();
    err = null;
    try {
      await svc.setOwner('walletWithdrawals', 'u9');
    } catch (e) {
      err = e;
    }
    expect(err).toBeTruthy();
    await expect(svc.setOwner('walletWithdrawals', null)).resolves.toEqual({ source: 'walletWithdrawals', ownerId: null });
  });

  it('sends one digest a day when something waits', async () => {
    const p = prisma({ usedReports: 3 });
    expect(await new ApprovalsService(p, lock).digest(AT_10_CAIRO)).toBe(true);
    expect(p.notification.create).toHaveBeenCalledTimes(1);
    expect(await new ApprovalsService(prisma({ usedReports: 3 }, true), lock).digest(AT_10_CAIRO)).toBe(false);
    expect(await new ApprovalsService(prisma({}), lock).digest(AT_10_CAIRO)).toBe(false);
  });
});
