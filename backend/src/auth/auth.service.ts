import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { RegisterTraderDto } from './dto/register-trader.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { MailService } from '../common/mail/mail.service';
import { passwordResetEmail } from './password-reset.email';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private mail: MailService,
  ) {}

  async register(dto: RegisterDto) {
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          role: 'CUSTOMER',
        },
      });

      const { password, ...userResult } = user;
      return {
        user: {
          id: userResult.id,
          email: userResult.email,
          name: userResult.name,
          phone: userResult.phone,
          role: userResult.role,
          createdAt: userResult.createdAt,
          updatedAt: userResult.updatedAt,
          isActive: userResult.isActive,
        },
        token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0),
      };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        // Distinguish the violated unique constraint — reporting a slug
        // collision as an email conflict sends the user down the wrong path.
        const target = String(error?.meta?.target ?? '');
        if (target.includes('companySlug')) {
          throw new ConflictException(
            'A company with a similar name already exists — please retry or adjust the company name'
          );
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }
  }

  async registerTrader(dto: RegisterTraderDto) {
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Generate company slug
    // Handle Arabic text by using timestamp for Arabic company names
    const isArabic = /[\u0600-\u06FF]/.test(dto.companyName);

    let companySlug: string;
    if (isArabic) {
      // For Arabic text, use timestamp + random to ensure uniqueness
      companySlug = `company-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    } else {
      companySlug = dto.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    // Check if slug exists
    const existingSlug = await this.prisma.traderProfile.findUnique({
      where: { companySlug },
    });

    const finalSlug = existingSlug
      ? `${companySlug}-${Date.now()}`
      : companySlug;

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          role: 'TRADER',
          traderProfile: {
            create: {
              companyName: dto.companyName,
              companySlug: finalSlug,
              description: dto.description,
              commercialRecord: dto.commercialRecord,
              taxId: dto.taxId,
              phone: dto.phone,
              address: dto.address,
              city: dto.city,
              governorate: dto.governorate,
            },
          },
        },
        include: {
          traderProfile: true,
        },
      });

      const { password, ...userResult } = user;
      return {
        user: {
          id: userResult.id,
          email: userResult.email,
          name: userResult.name,
          phone: userResult.phone,
          role: userResult.role,
          createdAt: userResult.createdAt,
          updatedAt: userResult.updatedAt,
          isActive: userResult.isActive,
        },
        traderProfile: userResult.traderProfile,
        token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0),
      };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        // Distinguish the violated unique constraint — reporting a slug
        // collision as an email conflict sends the user down the wrong path.
        const target = String(error?.meta?.target ?? '');
        if (target.includes('companySlug')) {
          throw new ConflictException(
            'A company with a similar name already exists — please retry or adjust the company name'
          );
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }
  }

  async registerCabinManufacturer(dto: RegisterTraderDto) {
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Generate company slug (Arabic-safe, mirrors registerTrader)
    const isArabic = /[\u0600-\u06FF]/.test(dto.companyName);
    let companySlug: string;
    if (isArabic) {
      companySlug = `cabin-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    } else {
      companySlug = dto.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    const existingSlug = await this.prisma.traderProfile.findUnique({
      where: { companySlug },
    });
    const finalSlug = existingSlug ? `${companySlug}-${Date.now()}` : companySlug;

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          role: 'CABIN_MANUFACTURER',
          traderProfile: {
            create: {
              companyName: dto.companyName,
              companySlug: finalSlug,
              description: dto.description,
              commercialRecord: dto.commercialRecord,
              taxId: dto.taxId,
              phone: dto.phone,
              address: dto.address,
              city: dto.city,
              governorate: dto.governorate,
              isCabinManufacturer: true,
            },
          },
        },
        include: {
          traderProfile: true,
        },
      });

      const { password, ...userResult } = user;
      return {
        user: {
          id: userResult.id,
          email: userResult.email,
          name: userResult.name,
          phone: userResult.phone,
          role: userResult.role,
          createdAt: userResult.createdAt,
          updatedAt: userResult.updatedAt,
          isActive: userResult.isActive,
        },
        traderProfile: userResult.traderProfile,
        token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0),
      };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        // Distinguish the violated unique constraint — reporting a slug
        // collision as an email conflict sends the user down the wrong path.
        const target = String(error?.meta?.target ?? '');
        if (target.includes('companySlug')) {
          throw new ConflictException(
            'A company with a similar name already exists — please retry or adjust the company name'
          );
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }
  }

  // Precomputed bcrypt hash used only to keep login timing constant for missing
  // or inactive accounts. It never matches a real password.
  private static readonly DUMMY_PASSWORD_HASH =
    '$2b$10$abcdefghijklmnopqrstuvwxycXWZ6XWZ6XWZ6XWZ6XWZ6XWZ6XWZ6XW';

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        traderProfile: true,
      },
    });

    // trustStatus BLOCKED is deliberately NOT a login gate. A trust-blocked
    // customer keeps account access — order history, support, appeals — and is
    // refused at order placement instead, with a 403 explaining what to do
    // (orders.service.ts). jwt.strategy.ts skips the same check for the same
    // reason. Blocking here contradicted both, and answered "Invalid
    // credentials", which pointed them at the one thing that was not wrong.
    const isDisabled = !user || !user.isActive;
    const passwordHash = isDisabled ? AuthService.DUMMY_PASSWORD_HASH : user.password;

    // Always run bcrypt.compare so timing is similar whether the user exists.
    const isPasswordValid = await bcrypt.compare(dto.password, passwordHash);

    if (isDisabled || !isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const { password, ...userResult } = user;
    return {
      user: {
        id: userResult.id,
        email: userResult.email,
        name: userResult.name,
        phone: userResult.phone,
        role: userResult.role,
        createdAt: userResult.createdAt,
        updatedAt: userResult.updatedAt,
        isActive: userResult.isActive,
      },
      traderProfile: userResult.traderProfile,
      token: this.generateToken(user.id, user.email, user.role, user.tokenVersion),
    };
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        isActive: true,
        // The admin panel hides its destructive screens on this; without it
        // the danger zone would be visible to every admin.
        isSuperAdmin: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateUser(userId: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.email !== undefined) {
      // Check if email is already taken
      const existingUser = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existingUser && existingUser.id !== userId) {
        throw new ConflictException('Email already in use');
      }
      updateData.email = dto.email;
    }
    if (dto.phone !== undefined) updateData.phone = dto.phone;

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    const { password, ...result } = updatedUser;
    return result;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isPasswordValid = await bcrypt.compare(dto.currentPassword, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword, tokenVersion: { increment: 1 } },
    });

    return {
      message: 'Password changed successfully',
      token: this.generateToken(updated.id, updated.email, updated.role, updated.tokenVersion),
    };
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    // Always return the same message so the endpoint does not leak whether the
    // email is registered.
    if (!user) {
      return {
        message: 'If an account exists, a password reset link has been sent.',
      };
    }

    const token = randomUUID();
    const tokenHash = this.hashResetToken(token);
    const ttlMinutes = 60;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: tokenHash,
        passwordResetExpires: expiresAt,
      },
    });

    // Deliver the link. Only the hash is stored, so this mail is the single
    // path by which the raw token ever reaches the account owner — without it
    // the reset flow is dead, which is how it shipped before MailService.
    const { subject, html } = passwordResetEmail({
      name: user.name,
      role: user.role,
      rawToken: token,
      expiresInMinutes: ttlMinutes,
    });
    const result = await this.mail.send({ to: user.email, subject, html });

    if (!result.sent) {
      // Logged, never surfaced: the response must stay identical whether the
      // account exists and whether delivery worked, or the endpoint becomes an
      // account-enumeration oracle.
      this.logger.error(
        `Password reset requested for user ${user.id} but the email could not be delivered: ${result.reason}`,
      );
    }

    return {
      message: 'If an account exists, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashResetToken(dto.token);

    const user = await this.prisma.user.findUnique({
      where: { passwordResetToken: tokenHash },
    });

    if (!user || !user.passwordResetExpires || user.passwordResetExpires < new Date()) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    return { message: 'Password reset successfully. Please log in.' };
  }

  private generateToken(userId: string, email: string, role: string, tokenVersion: number) {
    const payload = { sub: userId, email, role, tokenVersion };
    return this.jwtService.sign(payload);
  }
}

