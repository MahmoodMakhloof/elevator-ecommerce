import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { TradersService } from '../traders/traders.service';
import { isPubliclyVisible, visibilityBlockers } from './cabin-visibility';

const USER_SELECT = { id: true, name: true, email: true, phone: true } as const;

const COUNT_SELECT = {
  cabinMaterials: true,
  cabinFloorOptions: true,
  cabinDoorStyles: true,
  cabinOrders: true,
} as const;

/**
 * Admin-side management of cabin factories. Unlike the public catalog service,
 * every read here includes deactivated and unverified factories — those are the
 * ones an admin needs to see and fix.
 */
@Injectable()
export class CabinManufacturersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly tradersService: TradersService,
  ) {}

  async list(search?: string) {
    const where: Prisma.TraderProfileWhereInput = {
      isCabinManufacturer: true,
      ...(search
        ? {
            OR: [
              { companyName: { contains: search } },
              { user: { email: { contains: search } } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.traderProfile.findMany({
      where,
      include: {
        user: { select: USER_SELECT },
        cabinPricingProfile: { select: { isActive: true, currency: true, leadTimeDays: true } },
        _count: { select: COUNT_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => this.toRow(row));
  }

  async getOne(id: string) {
    const row = await this.prisma.traderProfile.findFirst({
      where: { id, isCabinManufacturer: true },
      include: {
        user: { select: USER_SELECT },
        cabinPricingProfile: true,
        _count: { select: COUNT_SELECT },
        cabinMaterials: { orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] },
        cabinFloorOptions: { orderBy: { sortOrder: 'asc' } },
        cabinDoorStyles: { orderBy: { sortOrder: 'asc' } },
        cabinOrders: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!row) throw new NotFoundException('Cabin manufacturer not found');

    return {
      ...this.toRow(row),
      pricing: row.cabinPricingProfile ?? null,
      catalog: {
        materials: row.cabinMaterials,
        floorOptions: row.cabinFloorOptions,
        doorStyles: row.cabinDoorStyles,
      },
      recentOrders: row.cabinOrders,
    };
  }

  private toRow(row: any) {
    const state = {
      isActive: row.isActive,
      isVerified: row.isVerified,
      hasActivePricing: Boolean(row.cabinPricingProfile?.isActive),
    };
    return {
      id: row.id,
      companyName: row.companyName,
      companySlug: row.companySlug,
      description: row.description ?? null,
      commercialRecord: row.commercialRecord ?? null,
      taxId: row.taxId ?? null,
      phone: row.phone ?? null,
      address: row.address ?? null,
      city: row.city ?? null,
      governorate: row.governorate ?? null,
      isActive: row.isActive,
      isVerified: row.isVerified,
      hasPricing: state.hasActivePricing,
      publiclyVisible: isPubliclyVisible(state),
      visibilityBlockers: visibilityBlockers(state),
      counts: {
        materials: row._count?.cabinMaterials ?? 0,
        floorOptions: row._count?.cabinFloorOptions ?? 0,
        doorStyles: row._count?.cabinDoorStyles ?? 0,
        orders: row._count?.cabinOrders ?? 0,
      },
      user: row.user,
      createdAt: row.createdAt,
    };
  }
}
