import { randomBytes } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { TotpService, generateRecoveryCodes, RECOVERY_CODE_COUNT } from './totp.service';
import { TotpAttemptsService } from './totp-attempts.service';
import { totpCodeAt } from './totp-codec';
import { decryptTotpSecret, TotpKeyMissingError } from './totp-crypto';

jest.mock('bcrypt', () => ({ compare: jest.fn(), hash: jest.fn() }));

const KEY = randomBytes(32).toString('base64');
const NOW = Date.UTC(2026, 11, 13, 10, 0, 0);
const STEP = 30_000;

type Row = Record<string, any>;

/** A tiny in-memory Prisma: just the calls TotpService makes, with real updateMany/OR semantics. */
function makeDb(user: Row) {
  const users: Row[] = [{ role: 'ADMIN', isActive: true, tokenVersion: 0, totpSecret: null, totpEnabledAt: null, totpLastStep: null, password: 'hash', ...user }];
  const codes: Row[] = [];
  const prisma: any = {
    user: {
      findUnique: jest.fn(async ({ where }: any) => users.find((u) => u.id === where.id) ?? null),
      update: jest.fn(async ({ where, data }: any) => {
        const u = users.find((x) => x.id === where.id)!;
        for (const [k, v] of Object.entries<any>(data)) {
          u[k] = v && typeof v === 'object' && 'increment' in v ? u[k] + v.increment : v;
        }
        return u;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hit = users.filter(
          (u) =>
            u.id === where.id &&
            where.OR.some((c: any) => ('totpLastStep' in c && c.totpLastStep === null ? u.totpLastStep === null : c.totpLastStep?.lt !== undefined && u.totpLastStep !== null && u.totpLastStep < c.totpLastStep.lt)),
        );
        hit.forEach((u) => Object.assign(u, data));
        return { count: hit.length };
      }),
    },
    totpRecoveryCode: {
      count: jest.fn(async ({ where }: any) => codes.filter((c) => c.userId === where.userId && (where.usedAt === null ? c.usedAt === null : true)).length),
      deleteMany: jest.fn(async ({ where }: any) => {
        for (let i = codes.length - 1; i >= 0; i -= 1) if (codes[i].userId === where.userId) codes.splice(i, 1);
        return {};
      }),
      createMany: jest.fn(async ({ data }: any) => {
        data.forEach((d: any) => codes.push({ usedAt: null, ...d }));
        return { count: data.length };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hit = codes.filter((c) => c.userId === where.userId && c.codeHash === where.codeHash && c.usedAt === null);
        hit.forEach((c) => Object.assign(c, data));
        return { count: hit.length };
      }),
    },
    systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (ops: Promise<any>[]) => Promise.all(ops)),
  };
  return { prisma, users, codes };
}

function build(user: Row = { id: 'a1', email: 'admin@montra.test' }) {
  const db = makeDb(user);
  const jwt = new JwtService({ secret: 'x'.repeat(40) });
  const attempts = new TotpAttemptsService();
  const lockout: any = { isLocked: jest.fn().mockResolvedValue(false), recordFailure: jest.fn(), reset: jest.fn() };
  const activity: any = { create: jest.fn().mockResolvedValue({}) };
  const service = new TotpService(db.prisma, jwt, attempts, lockout, activity);
  return { service, ...db, attempts, lockout, activity, jwt };
}

/** Enrol the in-memory admin and return the plain secret. */
async function enrol(t: ReturnType<typeof build>) {
  const { secret } = await t.service.beginEnrollment('a1');
  const { recoveryCodes } = await t.service.confirmEnrollment('a1', totpCodeAt(secret, NOW), new Date(NOW));
  return { secret, recoveryCodes };
}

describe('TotpService', () => {
  const OLD = { ...process.env };
  beforeEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = KEY;
    process.env.JWT_SECRET = 'j'.repeat(48);
    process.env.THROTTLE_STORAGE = 'memory';
    (bcrypt.compare as jest.Mock).mockReset().mockResolvedValue(true);
  });
  afterAll(() => {
    process.env = OLD;
  });

  describe('enrolment', () => {
    it('refuses to enrol without an encryption key and stores nothing', async () => {
      delete process.env.TOTP_ENCRYPTION_KEY;
      const t = build();
      await expect(t.service.beginEnrollment('a1')).rejects.toBeInstanceOf(TotpKeyMissingError);
      expect(t.users[0].totpSecret).toBeNull();
    });

    it('stores the secret ENCRYPTED, returns otpauth URI + QR data URL + manual key', async () => {
      const t = build();
      const r = await t.service.beginEnrollment('a1');
      expect(r.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
      expect(r.otpauthUrl).toContain(`secret=${r.secret}`);
      expect(r.qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);
      expect(t.users[0].totpSecret).not.toContain(r.secret);
      expect(decryptTotpSecret(t.users[0].totpSecret)).toBe(r.secret);
      expect(t.users[0].totpEnabledAt).toBeNull(); // pending until a code proves it
    });

    it('only admins may enrol', async () => {
      const t = build({ id: 'a1', role: 'CUSTOMER' });
      await expect(t.service.beginEnrollment('a1')).rejects.toThrow('admin accounts');
    });

    it('rejects a wrong confirmation code and leaves 2FA off', async () => {
      const t = build();
      await t.service.beginEnrollment('a1');
      await expect(t.service.confirmEnrollment('a1', '000000', new Date(NOW))).rejects.toThrow();
      expect(t.users[0].totpEnabledAt).toBeNull();
    });

    it('confirms with a valid code: enables, mints 10 hashed single-use codes, ends other sessions', async () => {
      const t = build();
      const { recoveryCodes } = await enrol(t);
      expect(recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT);
      expect(new Set(recoveryCodes).size).toBe(RECOVERY_CODE_COUNT);
      expect(t.users[0].totpEnabledAt).toEqual(new Date(NOW));
      expect(t.users[0].tokenVersion).toBe(1);
      expect(t.codes).toHaveLength(RECOVERY_CODE_COUNT);
      for (const c of t.codes) {
        expect(c.codeHash).toMatch(/^[0-9a-f]{64}$/);
        expect(recoveryCodes.join('|')).not.toContain(c.codeHash);
      }
    });

    it('refuses to start a second enrolment while enabled', async () => {
      const t = build();
      await enrol(t);
      await expect(t.service.beginEnrollment('a1')).rejects.toMatchObject({ response: { error: 'TOTP_ALREADY_ENABLED' } });
    });
  });

  describe('code verification', () => {
    it('accepts a valid code and ±1 step of drift, rejects garbage', async () => {
      const t = build();
      const { secret } = await enrol(t);
      const user = () => t.users[0] as any;
      expect(await t.service.verifySecondFactor(user(), { code: '12345' }, new Date(NOW))).toBe(false);
      expect(await t.service.verifySecondFactor(user(), { code: 'abcdef' }, new Date(NOW))).toBe(false);
      expect(await t.service.verifySecondFactor(user(), { code: '000000' }, new Date(NOW + 5 * STEP))).toBe(false);
      // enrolment used step(NOW); the next step's code is fresh
      expect(await t.service.verifySecondFactor(user(), { code: totpCodeAt(secret, NOW + STEP) }, new Date(NOW + STEP))).toBe(true);
      // a code one step in the past relative to the clock is still inside the window
      expect(await t.service.verifySecondFactor(user(), { code: totpCodeAt(secret, NOW + 2 * STEP) }, new Date(NOW + 3 * STEP))).toBe(true);
    });

    it('REJECTS a replay of the same code within the same step', async () => {
      const t = build();
      const { secret } = await enrol(t);
      const at = new Date(NOW + STEP);
      const code = totpCodeAt(secret, at.getTime());
      expect(await t.service.verifySecondFactor(t.users[0] as any, { code }, at)).toBe(true);
      expect(await t.service.verifySecondFactor(t.users[0] as any, { code }, at)).toBe(false);
      // and an older step than the last accepted one cannot be replayed either
      expect(await t.service.verifySecondFactor(t.users[0] as any, { code: totpCodeAt(secret, NOW) }, at)).toBe(false);
    });

    it('the enrolment confirmation code itself cannot be replayed to log in', async () => {
      const t = build();
      const { secret } = await enrol(t);
      expect(await t.service.verifySecondFactor(t.users[0] as any, { code: totpCodeAt(secret, NOW) }, new Date(NOW))).toBe(false);
    });

    it('a recovery code works exactly once, in any case/dash form', async () => {
      const t = build();
      const { recoveryCodes } = await enrol(t);
      const code = recoveryCodes[3];
      expect(await t.service.verifySecondFactor(t.users[0] as any, { recoveryCode: code.toLowerCase().replace('-', ' ') })).toBe(true);
      expect(await t.service.verifySecondFactor(t.users[0] as any, { recoveryCode: code })).toBe(false);
      expect(await t.service.verifySecondFactor(t.users[0] as any, { recoveryCode: 'AAAAA-BBBBB' })).toBe(false);
      expect((await t.service.status('a1')).recoveryCodesRemaining).toBe(RECOVERY_CODE_COUNT - 1);
    });

    it('generateRecoveryCodes: 10 unique XXXXX-XXXXX codes from an unambiguous alphabet', () => {
      const codes = generateRecoveryCodes();
      expect(codes).toHaveLength(10);
      expect(new Set(codes).size).toBe(10);
      codes.forEach((c) => expect(c).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/));
    });
  });

  describe('login challenge', () => {
    it('issues a 5-minute challenge that is NOT a valid session token', async () => {
      const t = build();
      await enrol(t);
      const c = t.service.issueChallenge(t.users[0] as any);
      expect(c).toMatchObject({ requiresTotp: true, expiresInSeconds: 300 });
      const payload: any = t.jwt.decode(c.challengeToken);
      expect(payload.exp - payload.iat).toBe(300);
      // verifying with the session secret (what JwtStrategy does) must fail
      expect(() => t.jwt.verify(c.challengeToken, { secret: process.env.JWT_SECRET })).toThrow();
    });

    it('exchanges challenge + valid code for the admin; the challenge is single-use', async () => {
      const t = build();
      const { secret } = await enrol(t);
      const at = NOW + 4 * STEP;
      jest.useFakeTimers({ now: at });
      try {
        const c = t.service.issueChallenge(t.users[0] as any);
        const user = await t.service.completeLogin({ challengeToken: c.challengeToken, code: totpCodeAt(secret, at) }, '1.1.1.1');
        expect(user.id).toBe('a1');
        expect(t.lockout.reset).toHaveBeenCalled();
        await expect(
          t.service.completeLogin({ challengeToken: c.challengeToken, code: totpCodeAt(secret, at + STEP) }, '1.1.1.1'),
        ).rejects.toMatchObject({ status: 429 });
      } finally {
        jest.useRealTimers();
      }
    });

    it('a recovery code completes login', async () => {
      const t = build();
      const { recoveryCodes } = await enrol(t);
      const c = t.service.issueChallenge(t.users[0] as any);
      const user = await t.service.completeLogin({ challengeToken: c.challengeToken, recoveryCode: recoveryCodes[0] });
      expect(user.id).toBe('a1');
    });

    it('locks the challenge after 5 wrong codes — even the right code is then refused', async () => {
      const t = build();
      const { secret } = await enrol(t);
      const c = t.service.issueChallenge(t.users[0] as any);
      for (let i = 0; i < 4; i += 1) {
        await expect(t.service.completeLogin({ challengeToken: c.challengeToken, code: '000000' }, '9.9.9.9')).rejects.toMatchObject({ status: 401 });
      }
      await expect(t.service.completeLogin({ challengeToken: c.challengeToken, code: '000000' }, '9.9.9.9')).rejects.toMatchObject({ status: 429 });
      await expect(
        t.service.completeLogin({ challengeToken: c.challengeToken, code: totpCodeAt(secret, Date.now() + 20 * STEP) }, '9.9.9.9'),
      ).rejects.toMatchObject({ status: 429 });
      expect(t.lockout.recordFailure).toHaveBeenCalledTimes(5); // also feeds the account lockout
    });

    it('a challenge dies when the admin disables/resets 2FA or sessions are revoked', async () => {
      const t = build();
      await enrol(t);
      const c = t.service.issueChallenge(t.users[0] as any);
      t.users[0].tokenVersion += 1;
      await expect(t.service.completeLogin({ challengeToken: c.challengeToken, code: '123456' })).rejects.toMatchObject({ status: 401 });
    });

    it('rejects a forged / expired challenge token', async () => {
      const t = build();
      await expect(t.service.completeLogin({ challengeToken: 'x'.repeat(40), code: '123456' })).rejects.toMatchObject({ status: 401 });
      const forged = t.jwt.sign({ typ: 'admin-totp-challenge', sub: 'a1', jti: 'z', tv: 0 }, { secret: 'other-secret-other-secret-other' });
      await expect(t.service.completeLogin({ challengeToken: forged, code: '123456' })).rejects.toMatchObject({ status: 401 });
    });
  });

  describe('disable / reset', () => {
    it('disable needs the current password AND a valid code', async () => {
      const t = build();
      const { secret } = await enrol(t);
      const code = () => totpCodeAt(secret, NOW + STEP);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(t.service.disable('a1', { password: 'bad', code: code() })).rejects.toThrow('Invalid credentials');
      expect(t.users[0].totpEnabledAt).not.toBeNull();
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      jest.useFakeTimers({ now: NOW + STEP });
      try {
        await expect(t.service.disable('a1', { password: 'ok', code: '000000' })).rejects.toMatchObject({ status: 401 });
        expect(t.users[0].totpEnabledAt).not.toBeNull();
        await t.service.disable('a1', { password: 'ok', code: code() });
      } finally {
        jest.useRealTimers();
      }
      expect(t.users[0]).toMatchObject({ totpSecret: null, totpEnabledAt: null, totpLastStep: null });
      expect(t.codes).toHaveLength(0);
      expect(t.activity.create).toHaveBeenCalledWith(expect.objectContaining({ action: 'totp_disabled' }));
    });

    it("a superadmin reset clears another admin's 2FA, ends their sessions and is audited", async () => {
      const t = build();
      await enrol(t);
      const before = t.users[0].tokenVersion;
      const r = await t.service.resetFor('a1', { id: 'root', email: 'root@montra.test' });
      expect(r).toEqual({ reset: true, hadTotp: true });
      expect(t.users[0]).toMatchObject({ totpSecret: null, totpEnabledAt: null });
      expect(t.users[0].tokenVersion).toBe(before + 1);
      expect(t.activity.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'root', entityId: 'a1', action: 'totp_reset', metadata: expect.objectContaining({ resetBy: 'root@montra.test' }) }),
      );
    });

    it('refuses to reset yourself or a non-admin', async () => {
      const t = build();
      await expect(t.service.resetFor('a1', { id: 'a1', email: 'x' })).rejects.toThrow('your own');
      const c = build({ id: 'c1', role: 'CUSTOMER' });
      await expect(c.service.resetFor('c1', { id: 'root', email: 'r' })).rejects.toThrow('Admin not found');
    });
  });
});
