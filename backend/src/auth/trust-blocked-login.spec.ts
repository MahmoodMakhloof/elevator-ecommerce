import { Test, TestingModule } from "@nestjs/testing";
import { UnauthorizedException } from "@nestjs/common";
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

/**
 * A trust-blocked customer must still be able to sign in.
 *
 * The design says so in two places: jwt.strategy.ts deliberately does not
 * check trustStatus ("trust-blocked customers keep account access — orders
 * history, support, appeals"), and orders.service.ts rejects them at order
 * placement with a 403 and an Arabic explanation of what to do. login()
 * contradicted both by refusing them outright — and told them their password
 * was wrong, so the one action left open to them (contacting support to appeal)
 * was the last thing the error pointed at.
 */
describe("AuthService.login — trust-blocked customers", () => {
  let service: AuthService;
  let prisma: any;

  const blockedUser = {
    id: "u1",
    email: "blocked@example.com",
    password: "hash",
    name: "Blocked",
    phone: "010",
    role: "CUSTOMER",
    isActive: true,
    trustStatus: "BLOCKED",
    tokenVersion: 0,
    traderProfile: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      traderProfile: { findUnique: jest.fn().mockResolvedValue(null) },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { sign: jest.fn().mockReturnValue("token") } },
        { provide: MailService, useValue: { isConfigured: true, send: jest.fn() } },
        {
          provide: LoginLockoutService,
          useValue: {
            isLocked: jest.fn().mockResolvedValue(false),
            recordFailure: jest.fn(),
            reset: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  it("signs a blocked customer in so they can see their orders and appeal", async () => {
    prisma.user.findUnique.mockResolvedValue(blockedUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const result: any = await service.login({
      email: blockedUser.email,
      password: "correct",
    } as any);

    expect(result.token).toBe("token");
    expect(result.user.id).toBe("u1");
  });

  it("still rejects a wrong password for a blocked customer", async () => {
    prisma.user.findUnique.mockResolvedValue(blockedUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(
      service.login({ email: blockedUser.email, password: "wrong" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("still refuses a deactivated account — isActive is a real disable", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...blockedUser, isActive: false });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    await expect(
      service.login({ email: blockedUser.email, password: "correct" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("still refuses an unknown email", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(
      service.login({ email: "nobody@example.com", password: "x" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
