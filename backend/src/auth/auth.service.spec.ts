import { Test, TestingModule } from "@nestjs/testing";
import {
  ConflictException,
  UnauthorizedException,
  BadRequestException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { AuthService } from "./auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../common/mail/mail.service";
import { LoginLockoutService } from "./login-lockout.service";

jest.mock("bcrypt", () => ({
  hash: jest.fn().mockResolvedValue("hashed"),
  compare: jest.fn(),
}));

describe("AuthService", () => {
  let service: AuthService;
  let prisma: any;
  let jwt: JwtService;

  const mockPrisma = {
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findFirst: jest.fn(),
    },
    traderProfile: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
  };

  const mockJwtService = {
    sign: jest.fn().mockReturnValue("token"),
  };

  const mockLockout = {
    isLocked: jest.fn().mockResolvedValue(false),
    recordFailure: jest.fn().mockResolvedValue(undefined),
    reset: jest.fn().mockResolvedValue(undefined),
  };

  const mockMailService = {
    isConfigured: true,
    send: jest.fn().mockResolvedValue({ sent: true }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
        { provide: MailService, useValue: mockMailService },
        { provide: LoginLockoutService, useValue: mockLockout },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get(PrismaService);
    jwt = module.get(JwtService);
    jest.clearAllMocks();
    mockLockout.isLocked.mockResolvedValue(false);
    mockJwtService.sign.mockReturnValue("token");
    mockMailService.send.mockResolvedValue({ sent: true });
  });

  describe("register", () => {
    it("creates a customer and returns a token", async () => {
      prisma.user.create.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        name: "A",
        phone: "010",
        role: "CUSTOMER",
        isActive: true,
        tokenVersion: 0,
      });

      const result = await service.register({
        email: "a@b.com",
        password: "secret",
        name: "A",
        phone: "010",
      } as any);

      expect(result.user.email).toBe("a@b.com");
      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({ tokenVersion: 0 })
      );
    });

    it("hashes new passwords with bcrypt cost 12 (SEC-10)", async () => {
      prisma.user.create.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A", phone: "010", role: "CUSTOMER", isActive: true, tokenVersion: 0 });
      await service.register({ email: "a@b.com", password: "a-long-passphrase", name: "A", phone: "010" } as any);
      expect(bcrypt.hash).toHaveBeenCalledWith("a-long-passphrase", 12);
    });

    it("throws ConflictException on duplicate email", async () => {
      prisma.user.create.mockRejectedValue({ code: "P2002" });

      await expect(
        service.register({
          email: "a@b.com",
          password: "secret",
          name: "A",
          phone: "010",
        } as any)
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe("login", () => {
    it("includes tokenVersion in the JWT payload", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        password: "hashed",
        name: "A",
        phone: "010",
        role: "CUSTOMER",
        isActive: true,
        tokenVersion: 3,
        traderProfile: null,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await service.login({ email: "a@b.com", password: "secret" });

      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({ tokenVersion: 3 })
      );
    });

    it("signs ADMIN tokens for 12 hours and everyone else with the default lifetime (SEC-4)", async () => {
      const base = { id: "u1", email: "a@b.com", password: "hashed", name: "A", phone: "010", isActive: true, tokenVersion: 0, traderProfile: null };
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      prisma.user.findUnique.mockResolvedValueOnce({ ...base, role: "ADMIN" });
      await service.login({ email: "a@b.com", password: "secret" });
      expect(jwt.sign).toHaveBeenLastCalledWith(expect.objectContaining({ role: "ADMIN" }), { expiresIn: "12h" });

      prisma.user.findUnique.mockResolvedValueOnce({ ...base, role: "CUSTOMER" });
      await service.login({ email: "a@b.com", password: "secret" });
      expect(jwt.sign).toHaveBeenLastCalledWith(expect.objectContaining({ role: "CUSTOMER" }));
    });

    it("refuses a locked account with 429 before touching the database", async () => {
      mockLockout.isLocked.mockResolvedValue(true);
      await expect(
        service.login({ email: "a@b.com", password: "secret" })
      ).rejects.toMatchObject({ status: 429 });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it("records a failure on a wrong password and resets on success", async () => {
      const user = {
        id: "u1", email: "a@b.com", password: "hashed", role: "CUSTOMER",
        isActive: true, tokenVersion: 0, traderProfile: null,
      };
      prisma.user.findUnique.mockResolvedValue(user);
      (bcrypt.compare as jest.Mock).mockResolvedValueOnce(false);
      await expect(
        service.login({ email: "a@b.com", password: "wrong" }, "203.0.113.7")
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(mockLockout.recordFailure).toHaveBeenCalledWith("a@b.com", "203.0.113.7");

      (bcrypt.compare as jest.Mock).mockResolvedValueOnce(true);
      await service.login({ email: "a@b.com", password: "right" }, "203.0.113.7");
      expect(mockLockout.reset).toHaveBeenCalledWith("a@b.com", "203.0.113.7");
    });

    it("rejects a trader whose profile was deactivated", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1", email: "t@b.com", password: "hashed", role: "TRADER",
        isActive: true, tokenVersion: 0, traderProfile: { isActive: false },
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      await expect(
        service.login({ email: "t@b.com", password: "secret" })
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("stamps the original issued-at (oiat) claim", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1", email: "a@b.com", password: "hashed", role: "CUSTOMER",
        isActive: true, tokenVersion: 0, traderProfile: null,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      await service.login({ email: "a@b.com", password: "secret" });
      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({ oiat: expect.any(Number) })
      );
    });

    it("rejects inactive users", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        isActive: false,
      });

      await expect(
        service.login({ email: "a@b.com", password: "secret" })
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe("changePassword", () => {
    it("increments tokenVersion and returns a fresh token", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        password: "old",
        email: "a@b.com",
        role: "CUSTOMER",
        tokenVersion: 1,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      prisma.user.update.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        role: "CUSTOMER",
        tokenVersion: 2,
      });

      const result = await service.changePassword("u1", {
        currentPassword: "old",
        newPassword: "new",
      } as any);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tokenVersion: { increment: 1 },
          }),
        })
      );
      expect(result.token).toBe("token");
      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({ tokenVersion: 2 })
      );
    });

    it("clears any outstanding password-reset token", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1", password: "old", email: "a@b.com", role: "CUSTOMER", tokenVersion: 1,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      prisma.user.update.mockResolvedValue({ id: "u1", email: "a@b.com", role: "CUSTOMER", tokenVersion: 2 });

      await service.changePassword("u1", { currentPassword: "old", newPassword: "new" } as any);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ passwordResetToken: null, passwordResetExpires: null }),
        })
      );
    });
  });

  describe("updateUser (PATCH /auth/me)", () => {
    const current = {
      id: "u1", email: "old@b.com", password: "hashed", name: "A", role: "CUSTOMER", tokenVersion: 4,
    };

    it("updates name/phone without a password and returns only safe fields", async () => {
      prisma.user.findUnique.mockResolvedValue(current);
      prisma.user.update.mockResolvedValue({ id: "u1", email: "old@b.com", name: "B", role: "CUSTOMER", tokenVersion: 4 });

      const result = await service.updateUser("u1", { name: "B", email: "old@b.com" });

      const call = prisma.user.update.mock.calls[0][0];
      expect(call.data).toEqual({ name: "B" });
      expect(call.select.password).toBeUndefined();
      expect(call.select.passwordResetToken).toBeUndefined();
      expect(call.select.isSuperAdmin).toBeUndefined();
      expect(result.user).not.toHaveProperty("tokenVersion");
      expect(result.token).toBeUndefined();
    });

    it("requires currentPassword to change the email", async () => {
      prisma.user.findUnique.mockResolvedValue(current);
      await expect(
        service.updateUser("u1", { email: "new@b.com" })
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("rejects a wrong currentPassword", async () => {
      prisma.user.findUnique.mockResolvedValue(current);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(
        service.updateUser("u1", { email: "new@b.com", currentPassword: "nope" })
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("bumps tokenVersion, re-issues a token and notifies the OLD address", async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(current) // the caller
        .mockResolvedValueOnce(null); // email not taken
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      prisma.user.update.mockResolvedValue({ id: "u1", email: "new@b.com", role: "CUSTOMER", tokenVersion: 5 });

      const result = await service.updateUser("u1", { email: "new@b.com", currentPassword: "pw" });

      expect(prisma.user.update.mock.calls[0][0].data).toEqual(
        expect.objectContaining({ email: "new@b.com", tokenVersion: { increment: 1 } })
      );
      expect(result.token).toBe("token");
      expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ tokenVersion: 5 }));
      expect(mockMailService.send).toHaveBeenCalledWith(expect.objectContaining({ to: "old@b.com" }));
    });
  });

  describe("revokeSessions (logout)", () => {
    it("bumps tokenVersion for a valid token matching the current version", async () => {
      (mockJwtService as any).verify = jest.fn().mockReturnValue({ sub: "u1", tokenVersion: 3 });
      await service.revokeSessions("tok");
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: "u1", tokenVersion: 3 },
        data: { tokenVersion: { increment: 1 } },
      });
    });

    it("ignores invalid tokens", async () => {
      (mockJwtService as any).verify = jest.fn(() => { throw new Error("bad"); });
      await service.revokeSessions("tok");
      await service.revokeSessions(undefined);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it("never revokes with a scoped (Cabin Studio) token", async () => {
      (mockJwtService as any).verify = jest.fn().mockReturnValue({ sub: "u1", tokenVersion: 3, scope: "studio" });
      await service.revokeSessions("tok");
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });
  });

  describe("forgotPassword", () => {
    it("stores a reset token for an existing user", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
      });
      prisma.user.update.mockResolvedValue({});

      const result = await service.forgotPassword({ email: "a@b.com" });

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "u1" },
          data: expect.objectContaining({
            passwordResetToken: expect.any(String),
            passwordResetExpires: expect.any(Date),
          }),
        })
      );
      expect(result.message).toMatch(/reset link/i);
    });

    it("returns the same message for unknown emails", async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const result = await service.forgotPassword({ email: "no@one.com" });

      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(result.message).toMatch(/reset link/i);
      expect(mockMailService.send).not.toHaveBeenCalled();
    });

    // The whole point of the flow. It used to hash and store the token and
    // then stop, so the link never reached anyone and a customer who forgot
    // their password could never recover the account.
    it("emails the reset link, carrying the RAW token (not the stored hash)", async () => {
      process.env.FRONTEND_CLIENT_URL = "https://montralift.com";
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        name: "A",
        role: "CUSTOMER",
      });
      prisma.user.update.mockResolvedValue({});

      await service.forgotPassword({ email: "a@b.com" });

      expect(mockMailService.send).toHaveBeenCalledTimes(1);
      const sent = mockMailService.send.mock.calls[0][0];
      expect(sent.to).toBe("a@b.com");

      const link = /https:\/\/montralift\.com\/reset-password\?token=([^"'\s&]+)/.exec(
        sent.html,
      );
      expect(link).not.toBeNull();

      // The DB stores the SHA-256 hash; the email must carry the raw token, or
      // the link resolves to nothing.
      const stored = prisma.user.update.mock.calls[0][0].data.passwordResetToken;
      expect(link![1]).not.toBe(stored);
      expect(stored).toMatch(/^[a-f0-9]{64}$/);
    });

    it("sends traders to the trader portal, not the storefront", async () => {
      process.env.FRONTEND_TRADER_URL = "https://trader.montralift.com";
      prisma.user.findUnique.mockResolvedValue({
        id: "t1",
        email: "t@b.com",
        name: "T",
        role: "TRADER",
      });
      prisma.user.update.mockResolvedValue({});

      await service.forgotPassword({ email: "t@b.com" });

      const sent = mockMailService.send.mock.calls[0][0];
      expect(sent.html).toContain("https://trader.montralift.com/reset-password?token=");
    });

    it("still answers normally when delivery fails (no account enumeration)", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        name: "A",
        role: "CUSTOMER",
      });
      prisma.user.update.mockResolvedValue({});
      mockMailService.send.mockResolvedValueOnce({
        sent: false,
        reason: "SMTP is not configured",
      });

      const result = await service.forgotPassword({ email: "a@b.com" });
      expect(result.message).toMatch(/reset link/i);
    });

    it("does not wait for SMTP (response time must not reveal the account)", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A", role: "CUSTOMER" });
      prisma.user.update.mockResolvedValue({});
      mockMailService.send.mockReturnValueOnce(new Promise(() => undefined)); // never settles

      const result = await service.forgotPassword({ email: "a@b.com" });
      expect(result.message).toMatch(/reset link/i);
    });
  });

  describe("resetPassword", () => {
    const CREATED = new Date("2026-01-01T00:00:00Z");
    const resetUser = (over: Record<string, unknown> = {}) => ({
      id: "u1",
      createdAt: CREATED,
      emailVerifiedAt: CREATED,
      loginPhone: null,
      loginPhoneVerifiedAt: null,
      ...over,
    });

    it("rejects an unknown, used or expired token (no row matched)", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.resetPassword({ token: "tok", newPassword: "newpass" })
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it("rejects when another request consumed the token first", async () => {
      prisma.user.findFirst.mockResolvedValue(resetUser());
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.resetPassword({ token: "tok", newPassword: "newpass" })
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("consumes the token atomically: match + expiry + clear in one update", async () => {
      prisma.user.findFirst.mockResolvedValue(resetUser());
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      await service.resetPassword({ token: "tok", newPassword: "newpass" });

      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: "u1",
          passwordResetToken: expect.stringMatching(/^[a-f0-9]{64}$/),
          passwordResetExpires: { gt: expect.any(Date) },
        },
        data: {
          password: "hashed",
          passwordResetToken: null,
          passwordResetExpires: null,
          tokenVersion: { increment: 1 },
        },
      });
    });

    it("never-verified email: removes a phone linked after sign-up, bumps tokenVersion, marks the email verified", async () => {
      prisma.user.findFirst.mockResolvedValue(
        resetUser({ emailVerifiedAt: null, loginPhone: "+201012345678", loginPhoneVerifiedAt: new Date("2026-01-02T00:00:00Z") }),
      );
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      await service.resetPassword({ token: "tok", newPassword: "newpass" });

      const data = prisma.user.updateMany.mock.calls[0][0].data;
      expect(data.loginPhone).toBeNull();
      expect(data.loginPhoneVerifiedAt).toBeNull();
      expect(data.tokenVersion).toEqual({ increment: 1 });
      expect(data.emailVerifiedAt).toEqual(expect.any(Date));
    });

    it("a verified email keeps the linked phone", async () => {
      prisma.user.findFirst.mockResolvedValue(
        resetUser({ loginPhone: "+201012345678", loginPhoneVerifiedAt: new Date("2026-01-02T00:00:00Z") }),
      );
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      await service.resetPassword({ token: "tok", newPassword: "newpass" });

      expect("loginPhone" in prisma.user.updateMany.mock.calls[0][0].data).toBe(false);
    });

    it("a phone-first account (phone proven at sign-up) keeps its phone even with an unverified email", async () => {
      prisma.user.findFirst.mockResolvedValue(
        resetUser({ emailVerifiedAt: null, loginPhone: "+201012345678", loginPhoneVerifiedAt: CREATED }),
      );
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      await service.resetPassword({ token: "tok", newPassword: "newpass" });

      expect("loginPhone" in prisma.user.updateMany.mock.calls[0][0].data).toBe(false);
    });
  });
});
