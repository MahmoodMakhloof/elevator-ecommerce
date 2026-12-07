import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { GeoService } from '../geo/geo.service';
import { PrismaService } from '../prisma/prisma.service';
import { SaveAddressDto } from './dto/save-address.dto';
import { UserRole } from '@prisma/client';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private activityLogsService: ActivityLogsService,
    @Optional() private geo?: GeoService,
  ) {}

  async getAddresses(userId: string) {
    return this.prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  }

  async saveAddress(userId: string, dto: SaveAddressDto) {
    // Addresses carry a geo region (docs/GEOGRAPHY.md): the one picked, else
    // the one the governorate text names. Store addresses are Egyptian today.
    if (this.geo) {
      if (dto.regionId) {
        await this.geo.assertRegion('EG', dto.regionId);
      } else {
        const regionId = await this.geo.resolveRegionId('EG', dto.governorate);
        if (regionId) dto = { ...dto, regionId };
      }
    }
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return tx.address.create({ data: { ...dto, userId } });
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    const result = await this.prisma.address.deleteMany({ where: { id: addressId, userId } });
    if (!result.count) throw new NotFoundException('Address not found');
    return { deleted: true };
  }

  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });
  }

  async findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /** Reset the failed-delivery counter and restore customer trust (admin action). */
  async unblockOrdering(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.prisma.user.update({
      where: { id },
      data: { failedDeliveries: 0, trustStatus: 'NORMAL', blockedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        failedDeliveries: true,
        trustStatus: true,
        blockedAt: true,
      },
    });
  }

  async update(id: string, data: { isActive?: boolean; role?: string }, adminId?: string, actor?: { isSuperAdmin?: boolean }) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Admin accounts are managed only through the superadmin screen. This
    // endpoint is @Roles('ADMIN'), so without this an ordinary admin could mint
    // a fellow admin by sending role: 'ADMIN', or disable one by sending
    // isActive: false — privilege escalation with no superadmin in the loop.
    if (user.role === UserRole.ADMIN || data.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Admin accounts are managed by a superadmin under Superadmin → Admins',
      );
    }

    // Suppliers and cabin factories carry a TraderProfile that this endpoint
    // neither creates nor removes. Flipping the role here would leave a
    // TRADER with no profile (broken portal) or a CUSTOMER still owning one.
    // Those accounts are created through their own admin flows.
    const PROFILE_ROLES: string[] = [UserRole.TRADER, UserRole.CABIN_MANUFACTURER];
    if (
      data.role &&
      data.role !== user.role &&
      (PROFILE_ROLES.includes(user.role) || PROFILE_ROLES.includes(data.role))
    ) {
      throw new BadRequestException(
        'Supplier and cabin-manufacturer roles cannot be switched here; create the account through its own admin flow',
      );
    }

    // FINANCE posts manual wallet entries and confirms top-ups: granting or
    // removing it is a superadmin decision (security audit 2026-12-07), never
    // something any admin can do to a friend's account.
    const touchesFinance =
      (data.role !== undefined && data.role !== user.role) &&
      (data.role === UserRole.FINANCE || user.role === UserRole.FINANCE);
    if (touchesFinance && !actor?.isSuperAdmin) {
      throw new ForbiddenException('Only a superadmin can grant or remove the FINANCE role');
    }

    const changes: any = {};
    const updateData: any = {};

    if (data.isActive !== undefined && data.isActive !== user.isActive) {
      updateData.isActive = data.isActive;
      updateData.tokenVersion = { increment: 1 };
      changes.isActive = { old: user.isActive, new: data.isActive };

      // Log status change
      if (adminId) {
        try {
          await this.activityLogsService.logUserStatusChanged(
            id,
            adminId,
            user.name,
            user.isActive,
            data.isActive,
          );
        } catch (error) {
          console.error("Failed to log activity:", error);
        }
      }
    }

    if (data.role && data.role !== user.role) {
      updateData.role = data.role as UserRole;
      updateData.tokenVersion = { increment: 1 };
      changes.role = { old: user.role, new: data.role };
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Log update if there are changes
    if (Object.keys(changes).length > 0 && adminId && !changes.isActive) {
      try {
        await this.activityLogsService.logUserUpdated(
          id,
          adminId,
          user.name,
          changes,
        );
      } catch (error) {
        console.error("Failed to log activity:", error);
      }
    }

    return updated;
  }
}

