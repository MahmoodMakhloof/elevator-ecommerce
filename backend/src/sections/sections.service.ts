import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { CreateCountryDto } from './dto/create-country.dto';
import { CalculateDistanceDto } from './dto/calculate-distance.dto';

@Injectable()
export class SectionsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Calculate distance between two points using Haversine formula
   * Returns distance in kilometers
   */
  private calculateHaversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return Math.round(distance * 100) / 100; // Round to 2 decimal places
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  // ========== Countries ==========

  async createCountry(dto: CreateCountryDto) {
    // Check if code already exists
    const existing = await this.prisma.sectionCountry.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      throw new BadRequestException(`Country with code ${dto.code} already exists`);
    }

    return this.prisma.sectionCountry.create({
      data: {
        name: dto.name,
        nameAr: dto.nameAr,
        code: dto.code,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async findAllCountries() {
    return this.prisma.sectionCountry.findMany({
      where: { isActive: true },
      include: {
        sections: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOneCountry(id: string) {
    const country = await this.prisma.sectionCountry.findUnique({
      where: { id },
      include: {
        sections: {
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!country) {
      throw new NotFoundException(`Country with ID ${id} not found`);
    }

    return country;
  }

  async findByCode(code: string) {
    const country = await this.prisma.sectionCountry.findUnique({
      where: { code },
      include: {
        sections: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!country) {
      throw new NotFoundException(`Country with code ${code} not found`);
    }

    return country;
  }

  // ========== Sections ==========

  async create(dto: CreateSectionDto) {
    // Verify country exists
    const country = await this.prisma.sectionCountry.findUnique({
      where: { id: dto.countryId },
    });

    if (!country) {
      throw new NotFoundException(`Country with ID ${dto.countryId} not found`);
    }

    // Validate coordinates
    if (dto.latitude < -90 || dto.latitude > 90) {
      throw new BadRequestException('Latitude must be between -90 and 90');
    }

    if (dto.longitude < -180 || dto.longitude > 180) {
      throw new BadRequestException('Longitude must be between -180 and 180');
    }

    return this.prisma.section.create({
      data: {
        name: dto.name,
        nameAr: dto.nameAr,
        countryId: dto.countryId,
        latitude: dto.latitude,
        longitude: dto.longitude,
        isActive: dto.isActive ?? true,
        ordersEnabled: dto.ordersEnabled ?? true,
      },
      include: {
        country: true,
      },
    });
  }

  async findAll(countryId?: string, isActive?: boolean, ordersEnabled?: boolean) {
    return this.prisma.section.findMany({
      where: {
        ...(countryId && { countryId }),
        ...(isActive !== undefined && { isActive }),
        ...(ordersEnabled !== undefined && { ordersEnabled }),
      },
      include: {
        country: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const section = await this.prisma.section.findUnique({
      where: { id },
      include: {
        country: true,
        traders: {
          include: {
            trader: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
          },
        },
      },
    });

    if (!section) {
      throw new NotFoundException(`Section with ID ${id} not found`);
    }

    return section;
  }

  async update(id: string, dto: UpdateSectionDto) {
    const section = await this.prisma.section.findUnique({
      where: { id },
    });

    if (!section) {
      throw new NotFoundException(`Section with ID ${id} not found`);
    }

    // Validate coordinates if provided
    if (dto.latitude !== undefined && (dto.latitude < -90 || dto.latitude > 90)) {
      throw new BadRequestException('Latitude must be between -90 and 90');
    }

    if (dto.longitude !== undefined && (dto.longitude < -180 || dto.longitude > 180)) {
      throw new BadRequestException('Longitude must be between -180 and 180');
    }

    // Verify country exists if provided
    if (dto.countryId) {
      const country = await this.prisma.sectionCountry.findUnique({
        where: { id: dto.countryId },
      });

      if (!country) {
        throw new NotFoundException(`Country with ID ${dto.countryId} not found`);
      }
    }

    const updated = await this.prisma.section.update({
      where: { id },
      data: dto,
      include: {
        country: true,
      },
    });
    // DEPRECATED path (docs/GEOGRAPHY.md): the Region is the source of truth;
    // mirror what the legacy page edits so the two never disagree.
    const regionId = (updated as any)?.regionId as string | null | undefined;
    if (regionId && this.prisma.region?.update) {
      await this.prisma.region.update({
        where: { id: regionId },
        data: {
          ...(dto.ordersEnabled !== undefined ? { ordersEnabled: dto.ordersEnabled } : {}),
          ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
        },
      });
    }
    return updated;
  }

  async remove(id: string) {
    const section = await this.prisma.section.findUnique({
      where: { id },
    });

    if (!section) {
      throw new NotFoundException(`Section with ID ${id} not found`);
    }

    return this.prisma.section.delete({
      where: { id },
    });
  }

  async findByCountry(countryId: string) {
    const country = await this.prisma.sectionCountry.findUnique({
      where: { id: countryId },
    });

    if (!country) {
      throw new NotFoundException(`Country with ID ${countryId} not found`);
    }

    return this.prisma.section.findMany({
      where: {
        countryId,
        isActive: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  // ========== Distance Calculations ==========

  async calculateDistance(dto: CalculateDistanceDto) {
    const source = await this.prisma.section.findUnique({
      where: { id: dto.sourceSectionId },
    });

    if (!source) {
      throw new NotFoundException(`Source section with ID ${dto.sourceSectionId} not found`);
    }

    const destination = await this.prisma.section.findUnique({
      where: { id: dto.destinationSectionId },
    });

    if (!destination) {
      throw new NotFoundException(`Destination section with ID ${dto.destinationSectionId} not found`);
    }

    const distance = this.calculateHaversineDistance(
      source.latitude,
      source.longitude,
      destination.latitude,
      destination.longitude
    );

    // Cache the distance
    await this.upsertDistance(dto.sourceSectionId, dto.destinationSectionId, distance);

    return {
      sourceSection: source,
      destinationSection: destination,
      distanceKm: distance,
    };
  }

  async getDistance(sourceSectionId: string, destinationSectionId: string): Promise<number> {
    // Check if same section
    if (sourceSectionId === destinationSectionId) {
      return 0;
    }

    // Try to get cached distance
    const cached = await this.prisma.sectionDistance.findUnique({
      where: {
        sourceSectionId_destinationSectionId: {
          sourceSectionId,
          destinationSectionId,
        },
      },
    });

    if (cached) {
      return cached.distanceKm;
    }

    // Calculate and cache if not found
    const sections = await this.prisma.section.findMany({
      where: {
        id: { in: [sourceSectionId, destinationSectionId] },
      },
    });

    if (sections.length !== 2) {
      throw new NotFoundException('One or both sections not found');
    }

    const source = sections.find((s) => s.id === sourceSectionId)!;
    const destination = sections.find((s) => s.id === destinationSectionId)!;

    const distance = this.calculateHaversineDistance(
      source.latitude,
      source.longitude,
      destination.latitude,
      destination.longitude
    );

    await this.upsertDistance(sourceSectionId, destinationSectionId, distance);

    return distance;
  }

  private async upsertDistance(sourceSectionId: string, destinationSectionId: string, distanceKm: number) {
    await this.prisma.sectionDistance.upsert({
      where: {
        sourceSectionId_destinationSectionId: {
          sourceSectionId,
          destinationSectionId,
        },
      },
      create: {
        sourceSectionId,
        destinationSectionId,
        distanceKm,
      },
      update: {
        distanceKm,
      },
    });
  }

  async getDistancesFromSection(sectionId: string) {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
    });

    if (!section) {
      throw new NotFoundException(`Section with ID ${sectionId} not found`);
    }

    return this.prisma.sectionDistance.findMany({
      where: { sourceSectionId: sectionId },
      include: {
        destinationSection: true,
      },
      orderBy: { distanceKm: 'asc' },
    });
  }

  // ========== Trader Sections ==========

  async getTraderSections(traderId: string) {
    return this.prisma.traderSection.findMany({
      where: { traderId },
      include: {
        section: {
          include: {
            country: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async updateTraderSections(traderId: string, sectionIds: string[]) {
    // Verify sections exist if provided
    if (sectionIds.length > 0) {
      const sections = await this.prisma.section.findMany({
        where: { id: { in: sectionIds } },
      });

      if (sections.length !== sectionIds.length) {
        throw new BadRequestException('One or more sections not found');
      }
    }

    // Delete existing relationships
    await this.prisma.traderSection.deleteMany({
      where: { traderId },
    });

    // Create new relationships (all active by default)
    if (sectionIds.length > 0) {
      await this.prisma.traderSection.createMany({
        data: sectionIds.map((sectionId) => ({
          traderId,
          sectionId,
          isActive: true,
        })),
      });
    }

    // If empty array, trader can deliver to all sections (backward compatibility)
    return this.getTraderSections(traderId);
  }

  /**
   * Toggle a trader section active/inactive status
   * Allows traders to temporarily deactivate sections without removing them
   */
  async toggleTraderSection(traderId: string, sectionId: string): Promise<any> {
    // Verify section exists
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
    });

    if (!section) {
      throw new BadRequestException('Section not found');
    }

    // Check if trader section exists
    let traderSection = await this.prisma.traderSection.findUnique({
      where: {
        traderId_sectionId: {
          traderId,
          sectionId,
        },
      },
      include: {
        section: {
          include: {
            country: true,
          },
        },
      },
    });

    if (!traderSection) {
      // Create new relationship with isActive = true by default
      traderSection = await this.prisma.traderSection.create({
        data: {
          traderId,
          sectionId,
          isActive: true,
        },
        include: {
          section: {
            include: {
              country: true,
            },
          },
        },
      });
    } else {
      // Toggle isActive status
      traderSection = await this.prisma.traderSection.update({
        where: {
          traderId_sectionId: {
            traderId,
            sectionId,
          },
        },
        data: {
          isActive: !traderSection.isActive,
        },
        include: {
          section: {
            include: {
              country: true,
            },
          },
        },
      });
    }

    return traderSection;
  }
}
