import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { BusinessTeamService, MAX_TEAM_SIZE } from './business-team.service';

type Row = { id: string; businessId: string; userId: string | null; invitedPhone: string | null; role: string; status: string; [k: string]: any };

/** In-memory stand-in for the three tables the service touches. */
function fakePrisma(seed: { users?: any[]; members?: Row[]; business?: any } = {}) {
  const users = seed.users ?? [];
  const members: Row[] = seed.members ?? [];
  const business = seed.business ?? { id: 'biz-1', userId: 'owner-1' };
  let n = 0;
  const withUser = (m: Row) => ({ ...m, user: users.find((u) => u.id === m.userId) ?? null });
  const matches = (m: Row, where: any): boolean => {
    for (const [k, v] of Object.entries<any>(where ?? {})) {
      if (k === 'OR') {
        if (!v.some((w: any) => matches(m, w))) return false;
      } else if (v && typeof v === 'object' && 'not' in v) {
        if (m[k] === v.not) return false;
      } else if (m[k] !== v) return false;
    }
    return true;
  };
  return {
    members,
    traderProfile: { findUnique: jest.fn(async () => business) },
    user: { findUnique: jest.fn(async ({ where }: any) => users.find((u) => (where.loginPhone ? u.loginPhone === where.loginPhone : u.id === where.id)) ?? null) },
    businessMember: {
      findFirst: jest.fn(async ({ where }: any) => members.find((m) => matches(m, where)) ?? null),
      findMany: jest.fn(async ({ where }: any) => members.filter((m) => matches(m, where)).map(withUser)),
      findUnique: jest.fn(async ({ where }: any) => members.find((m) => m.id === where.id) ?? null),
      count: jest.fn(async ({ where }: any) => members.filter((m) => matches(m, where)).length),
      create: jest.fn(async ({ data }: any) => {
        if (data.userId && members.some((m) => m.businessId === data.businessId && m.userId === data.userId)) throw Object.assign(new Error('dup'), { code: 'P2002' });
        const row: Row = { id: `m${++n}`, userId: null, invitedPhone: null, ...data };
        members.push(row);
        return withUser(row);
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const row = members.find((m) => m.id === where.id)!;
        Object.assign(row, data);
        return withUser(row);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hit = members.filter((m) => matches(m, where));
        hit.forEach((m) => Object.assign(m, data));
        return { count: hit.length };
      }),
    },
  };
}

const owner = (): Row => ({ id: 'own', businessId: 'biz-1', userId: 'owner-1', invitedPhone: null, role: 'OWNER', status: 'ACTIVE' });

describe('BusinessTeamService', () => {
  describe('invite', () => {
    it('creates a pending invite for a number with no account (binds later)', async () => {
      const db = fakePrisma({ members: [owner()] });
      const svc = new BusinessTeamService(db as any);
      const r = await svc.invite('biz-1', 'owner-1', '01012345678', 'SALES');
      expect(r).toMatchObject({ role: 'SALES', status: 'INVITED', phone: '+201012345678' });
      expect(db.members.find((m) => m.role === 'SALES')).toMatchObject({ userId: null, invitedPhone: '+201012345678', invitedById: 'owner-1' });
    });

    it('links an existing account right away but keeps it INVITED until they confirm', async () => {
      const db = fakePrisma({ members: [owner()], users: [{ id: 'u9', loginPhone: '+201012345678', role: 'CUSTOMER', isActive: true, traderProfile: null }] });
      const svc = new BusinessTeamService(db as any);
      await svc.invite('biz-1', 'owner-1', '+201012345678', 'ACCOUNTS');
      expect(db.members.find((m) => m.role === 'ACCOUNTS')).toMatchObject({ userId: 'u9', status: 'INVITED' });
    });

    it('refuses OWNER as a role, a bad phone, the owner themself, admins and duplicates', async () => {
      const db = fakePrisma({
        members: [owner()],
        users: [
          { id: 'owner-1', loginPhone: '+201000000001', role: 'TRADER', isActive: true, traderProfile: { id: 'biz-1' } },
          { id: 'adm', loginPhone: '+201000000002', role: 'ADMIN', isActive: true, traderProfile: null },
        ],
      });
      const svc = new BusinessTeamService(db as any);
      await expect(svc.invite('biz-1', 'owner-1', '01012345678', 'OWNER')).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.invite('biz-1', 'owner-1', 'abc', 'SALES')).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.invite('biz-1', 'owner-1', '+201000000001', 'SALES')).rejects.toBeInstanceOf(ConflictException);
      await expect(svc.invite('biz-1', 'owner-1', '+201000000002', 'SALES')).rejects.toBeInstanceOf(BadRequestException);
      await svc.invite('biz-1', 'owner-1', '01012345678', 'SALES');
      await expect(svc.invite('biz-1', 'owner-1', '01012345678', 'ACCOUNTS')).rejects.toBeInstanceOf(ConflictException);
    });

    it('re-inviting a removed member reuses the row', async () => {
      const db = fakePrisma({ members: [owner(), { id: 'old', businessId: 'biz-1', userId: null, invitedPhone: '+201012345678', role: 'SALES', status: 'REMOVED' }] });
      const svc = new BusinessTeamService(db as any);
      const r = await svc.invite('biz-1', 'owner-1', '01012345678', 'ACCOUNTS');
      expect(r).toMatchObject({ id: 'old', role: 'ACCOUNTS', status: 'INVITED' });
      expect(db.members).toHaveLength(2);
    });

    it('bounds the team size', async () => {
      const full = Array.from({ length: MAX_TEAM_SIZE }, (_, i) => ({ id: `x${i}`, businessId: 'biz-1', userId: `u${i}`, invitedPhone: null, role: i ? 'SALES' : 'OWNER', status: 'ACTIVE' }));
      const svc = new BusinessTeamService(fakePrisma({ members: full }) as any);
      await expect(svc.invite('biz-1', 'owner-1', '01012345678', 'SALES')).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('invite binding on first login', () => {
    it('binds a pending invite to the user that proves the number and activates it', async () => {
      const db = fakePrisma({ members: [owner(), { id: 'p', businessId: 'biz-1', userId: null, invitedPhone: '+201012345678', role: 'SALES', status: 'INVITED' }] });
      const svc = new BusinessTeamService(db as any);
      await expect(svc.bindInvites('new-user', '+201012345678')).resolves.toBe(1);
      expect(db.members.find((m) => m.id === 'p')).toMatchObject({ userId: 'new-user', status: 'ACTIVE' });
      expect(db.members.find((m) => m.id === 'p')!.joinedAt).toBeInstanceOf(Date);
    });

    it('ignores other numbers, removed invites and invites already linked to someone else', async () => {
      const db = fakePrisma({
        members: [
          owner(),
          { id: 'a', businessId: 'biz-1', userId: null, invitedPhone: '+201099999999', role: 'SALES', status: 'INVITED' },
          { id: 'b', businessId: 'biz-1', userId: null, invitedPhone: '+201012345678', role: 'SALES', status: 'REMOVED' },
          { id: 'c', businessId: 'biz-2', userId: 'someone-else', invitedPhone: '+201012345678', role: 'SALES', status: 'INVITED' },
        ],
      });
      const svc = new BusinessTeamService(db as any);
      await expect(svc.bindInvites('new-user', '+201012345678')).resolves.toBe(0);
      expect(db.members.filter((m) => m.userId === 'new-user')).toHaveLength(0);
    });

    it('a duplicate (business, user) leaves the invite pending instead of failing the login', async () => {
      const db = fakePrisma({ members: [owner(), { id: 'p', businessId: 'biz-1', userId: null, invitedPhone: '+201012345678', role: 'SALES', status: 'INVITED' }] });
      db.businessMember.updateMany.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'P2002' }));
      await expect(new BusinessTeamService(db as any).bindInvites('u', '+201012345678')).resolves.toBe(0);
    });
  });

  describe('owner protection', () => {
    const base = () => fakePrisma({ members: [owner(), { id: 's1', businessId: 'biz-1', userId: 's', invitedPhone: null, role: 'SALES', status: 'ACTIVE' }] });

    it('the owner can never be re-roled or removed, and OWNER cannot be granted', async () => {
      const svc = new BusinessTeamService(base() as any);
      await expect(svc.remove('biz-1', 'own')).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.changeRole('biz-1', 'own', 'SALES')).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.changeRole('biz-1', 's1', 'OWNER')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('changes a role and soft-removes a member; members of other businesses are not found', async () => {
      const db = base();
      const svc = new BusinessTeamService(db as any);
      await expect(svc.changeRole('biz-1', 's1', 'ACCOUNTS')).resolves.toMatchObject({ role: 'ACCOUNTS' });
      await expect(svc.remove('biz-1', 's1')).resolves.toMatchObject({ status: 'REMOVED' });
      expect(db.members.find((m) => m.id === 's1')).toBeDefined(); // row kept
      await expect(svc.remove('biz-2', 's1')).rejects.toBeInstanceOf(NotFoundException);
      await expect(svc.remove('biz-1', 's1')).rejects.toBeInstanceOf(NotFoundException); // already removed
    });
  });

  it('ensureOwner creates the OWNER row once', async () => {
    const db = fakePrisma({ members: [] });
    const svc = new BusinessTeamService(db as any);
    await svc.ensureOwner('biz-1');
    await svc.ensureOwner('biz-1');
    expect(db.members.filter((m) => m.role === 'OWNER')).toHaveLength(1);
    expect(db.members[0]).toMatchObject({ userId: 'owner-1', status: 'ACTIVE' });
  });
});
