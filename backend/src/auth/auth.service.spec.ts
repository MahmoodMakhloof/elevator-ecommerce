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
    },
    traderProfile: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
  };

  const mockJwtService = {
    sign: jest.fn().mockReturnValue("token"),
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
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get(PrismaService);
    jwt = module.get(JwtService);
    jest.clearAllMocks();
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
  });

  describe("resetPassword", () => {
    it("rejects expired tokens", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        passwordResetToken: "tok",
        passwordResetExpires: new Date(Date.now() - 1000),
      });

      await expect(
        service.resetPassword({ token: "tok", newPassword: "newpass" })
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("hashes the new password and clears the reset token", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        passwordResetToken: "tok",
        passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000),
      });
      prisma.user.update.mockResolvedValue({});

      await service.resetPassword({ token: "tok", newPassword: "newpass" });

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "u1" },
          data: expect.objectContaining({
            password: "hashed",
            passwordResetToken: null,
            passwordResetExpires: null,
            tokenVersion: { increment: 1 },
          }),
        })
      );
    });
  });
});
