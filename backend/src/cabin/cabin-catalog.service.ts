import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_MANUFACTURER_WHERE } from './cabin-visibility';
import {
  CreateCabinMaterialDto,
  UpdateCabinMaterialDto,
  CreateCabinFloorOptionDto,
  UpdateCabinFloorOptionDto,
  CreateCabinDoorStyleDto,
  UpdateCabinDoorStyleDto,
  UpsertCabinPricingDto,
} from './dto/cabin-catalog.dto';

const MANUFACTURER_PUBLIC_SELECT = {
  id: true,
  companyName: true,
  companySlug: true,
  description: true,
  descriptionAr: true,
  logo: true,
  coverImage: true,
  city: true,
  governorate: true,
  rating: true,
  isVerified: true,
} as const;

@Injectable()
export class CabinCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  // ───────────────────────── Public reads ─────────────────────────

  /** List active cabin manufacturers (the "pick a manufacturer first" step). */
  async listManufacturers() {
    const manufacturers = await this.prisma.traderProfile.findMany({
      where: PUBLIC_MANUFACTURER_WHERE,
      select: {
        ...MANUFACTURER_PUBLIC_SELECT,
        cabinPricingProfile: { select: { currency: true, leadTimeDays: true, basePrice: true } },
      },
      orderBy: { rating: 'desc' },
    });
    return manufacturers;
  }

  async getManufacturer(id: string) {
    const m = await this.prisma.traderProfile.findFirst({
      where: { id, ...PUBLIC_MANUFACTURER_WHERE },
      select: {
        ...MANUFACTURER_PUBLIC_SELECT,
        cabinPricingProfile: true,
      },
    });
    if (!m) throw new NotFoundException('Cabin manufacturer not found');
    return m;
  }

  /** Full public catalog for one manufacturer (active rows only). */
  async getCatalog(manufacturerId: string) {
    const manufacturer = await this.prisma.traderProfile.findFirst({
      where: { id: manufacturerId, ...PUBLIC_MANUFACTURER_WHERE },
      select: MANUFACTURER_PUBLIC_SELECT,
    });
    if (!manufacturer) throw new NotFoundException('Cabin manufacturer not found');

    const [materials, floors, doorStyles, pricing] = await Promise.all([
      this.prisma.cabinMaterial.findMany({
        where: { manufacturerId, isActive: true },
        orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
      }),
      this.prisma.cabinFloorOption.findMany({
        where: { manufacturerId, isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.cabinDoorStyle.findMany({
        where: { manufacturerId, isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.cabinPricingProfile.findUnique({ where: { manufacturerId } }),
    ]);

    return {
      manufacturer,
      wallMaterials: materials.filter((m) => m.kind === 'WALL'),
      ceilingMaterials: materials.filter((m) => m.kind === 'CEILING'),
      floorOptions: floors,
      doorStyles,
      pricing,
    };
  }

  // ──────────────────── Manufacturer-scoped CRUD ────────────────────
  // All scoped to the caller's own manufacturerId.

  listMyMaterials(manufacturerId: string) {
    return this.prisma.cabinMaterial.findMany({
      where: { manufacturerId },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
    });
  }

  createMaterial(manufacturerId: string, dto: CreateCabinMaterialDto) {
    return this.prisma.cabinMaterial.create({ data: { ...dto, manufacturerId } });
  }

  async updateMaterial(manufacturerId: string, id: string, dto: UpdateCabinMaterialDto) {
    await this.assertOwnership('cabinMaterial', manufacturerId, id);
    return this.prisma.cabinMaterial.update({ where: { id }, data: dto });
  }

  async deleteMaterial(manufacturerId: string, id: string) {
    await this.assertOwnership('cabinMaterial', manufacturerId, id);
    await this.prisma.cabinMaterial.delete({ where: { id } });
    return { message: 'Material deleted' };
  }

  listMyFloors(manufacturerId: string) {
    return this.prisma.cabinFloorOption.findMany({
      where: { manufacturerId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  createFloor(manufacturerId: string, dto: CreateCabinFloorOptionDto) {
    return this.prisma.cabinFloorOption.create({ data: { ...dto, manufacturerId } });
  }

  async updateFloor(manufacturerId: string, id: string, dto: UpdateCabinFloorOptionDto) {
    await this.assertOwnership('cabinFloorOption', manufacturerId, id);
    return this.prisma.cabinFloorOption.update({ where: { id }, data: dto });
  }

  async deleteFloor(manufacturerId: string, id: string) {
    await this.assertOwnership('cabinFloorOption', manufacturerId, id);
    await this.prisma.cabinFloorOption.delete({ where: { id } });
    return { message: 'Floor option deleted' };
  }

  listMyDoorStyles(manufacturerId: string) {
    return this.prisma.cabinDoorStyle.findMany({
      where: { manufacturerId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  createDoorStyle(manufacturerId: string, dto: CreateCabinDoorStyleDto) {
    return this.prisma.cabinDoorStyle.create({ data: { ...dto, manufacturerId } });
  }

  async updateDoorStyle(manufacturerId: string, id: string, dto: UpdateCabinDoorStyleDto) {
    await this.assertOwnership('cabinDoorStyle', manufacturerId, id);
    return this.prisma.cabinDoorStyle.update({ where: { id }, data: dto });
  }

  async deleteDoorStyle(manufacturerId: string, id: string) {
    await this.assertOwnership('cabinDoorStyle', manufacturerId, id);
    await this.prisma.cabinDoorStyle.delete({ where: { id } });
    return { message: 'Door style deleted' };
  }

  getMyPricing(manufacturerId: string) {
    return this.prisma.cabinPricingProfile.findUnique({ where: { manufacturerId } });
  }

  async upsertPricing(manufacturerId: string, dto: UpsertCabinPricingDto) {
    // A partial update is checked against what is already saved, so sending only
    // maxWidthMm cannot leave it below the stored minWidthMm.
    const current = await this.prisma.cabinPricingProfile.findUnique({ where: { manufacturerId } });
    const bounds: Array<[string, keyof UpsertCabinPricingDto, keyof UpsertCabinPricingDto]> = [
      ['width', 'minWidthMm', 'maxWidthMm'],
      ['depth', 'minDepthMm', 'maxDepthMm'],
      ['height', 'minHeightMm', 'maxHeightMm'],
    ];
    for (const [label, minKey, maxKey] of bounds) {
      const min = (dto[minKey] ?? (current as any)?.[minKey]) as number | undefined;
      const max = (dto[maxKey] ?? (current as any)?.[maxKey]) as number | undefined;
      if (min != null && max != null && min > max) {
        throw new BadRequestException(`Minimum ${label} (${min} mm) cannot exceed maximum ${label} (${max} mm)`);
      }
    }

    return this.prisma.cabinPricingProfile.upsert({
      where: { manufacturerId },
      update: dto,
      create: { ...dto, manufacturerId },
    });
  }

  /** Verify a catalog row belongs to the manufacturer before mutating it. */
  private async assertOwnership(
    model: 'cabinMaterial' | 'cabinFloorOption' | 'cabinDoorStyle',
    manufacturerId: string,
    id: string,
  ) {
    const row = await (this.prisma[model] as any).findFirst({
      where: { id, manufacturerId },
      select: { id: true },
    });
    if (!row) {
      throw new NotFoundException('Catalog item not found');
    }
  }
}
