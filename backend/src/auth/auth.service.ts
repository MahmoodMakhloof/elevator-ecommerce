import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { RegisterTraderDto } from './dto/register-trader.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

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
      token: this.generateToken(user.id, user.email, user.role),
    };
  }

  async registerTrader(dto: RegisterTraderDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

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
      token: this.generateToken(user.id, user.email, user.role),
    };
  }

  async registerCabinManufacturer(dto: RegisterTraderDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Generate company slug (Arabic-safe, mirrors registerTrader)
    const isArabic = /[؀-ۿ]/.test(dto.companyName);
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
      token: this.generateToken(user.id, user.email, user.role),
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        traderProfile: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);

    if (!isPasswordValid) {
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
      token: this.generateToken(user.id, user.email, user.role),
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

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { message: 'Password changed successfully' };
  }

  private generateToken(userId: string, email: string, role: string) {
    const payload = { sub: userId, email, role };
    return this.jwtService.sign(payload);
  }
}

